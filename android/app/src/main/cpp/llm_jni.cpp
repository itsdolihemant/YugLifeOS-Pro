// JNI bridge: runs a GGUF model on the phone with llama.cpp.
// Kept deliberately small: load one model, generate text, free it.
// Written against the current llama.cpp API (batch_ext + llama_process), not the
// deprecated llama_decode / llama_batch_get_one helpers.
#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>
#include <mutex>
#include <chrono>
#include "llama.h"

#define LOG_TAG "YugLLM"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

static llama_model   *g_model = nullptr;
static llama_context *g_ctx   = nullptr;
static const llama_vocab *g_vocab = nullptr;
static std::mutex     g_lock;

extern "C" {

JNIEXPORT jboolean JNICALL
Java_in_yugtools_yuglifepro_LlmService_nativeLoad(JNIEnv *env, jobject, jstring jpath, jint threads, jint nctx) {
    std::lock_guard<std::mutex> guard(g_lock);
    const char *path = env->GetStringUTFChars(jpath, nullptr);
    if (!path) return JNI_FALSE;

    if (g_ctx)   { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }

    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;           // CPU only on the phone

    g_model = llama_model_load_from_file(path, mp);
    env->ReleaseStringUTFChars(jpath, path);
    if (!g_model) { LOGE("model load failed"); return JNI_FALSE; }
    g_vocab = llama_model_get_vocab(g_model);

    llama_context_params cp = llama_context_default_params();
    cp.n_ctx     = nctx > 0 ? nctx : 1024;
    cp.n_batch   = 256;
    cp.n_ubatch  = 256;
    cp.n_threads = threads > 0 ? threads : 4;
    cp.n_threads_batch = threads > 0 ? threads : 4;

    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) { LOGE("context failed"); llama_model_free(g_model); g_model = nullptr; return JNI_FALSE; }
    LOGI("model loaded, threads=%d", cp.n_threads);
    return JNI_TRUE;
}

// Returns the generated text, or an empty string when nothing usable came out.
JNIEXPORT jstring JNICALL
Java_in_yugtools_yuglifepro_LlmService_nativeGenerate(JNIEnv *env, jobject, jstring jprompt, jint maxTokens) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (!g_ctx || !g_model) return env->NewStringUTF("");

    const char *prompt = env->GetStringUTFChars(jprompt, nullptr);
    if (!prompt) return env->NewStringUTF("");
    std::string p(prompt);
    env->ReleaseStringUTFChars(jprompt, prompt);

    // fresh state for every question
    llama_memory_t mem = llama_get_memory(g_ctx);
    if (mem) llama_memory_clear(mem, true);

    const bool add_bos = true;
    int n_prompt = -llama_tokenize(g_vocab, p.c_str(), (int)p.size(), nullptr, 0, add_bos, true);
    if (n_prompt <= 0) return env->NewStringUTF("");
    std::vector<llama_token> toks(n_prompt);
    if (llama_tokenize(g_vocab, p.c_str(), (int)p.size(), toks.data(), n_prompt, add_bos, true) < 0)
        return env->NewStringUTF("");

    struct llama_batch_ext *batch = llama_batch_ext_init(g_ctx);
    if (!batch) { LOGE("batch init failed"); return env->NewStringUTF(""); }

    // every token needs its own position, and the last one must ask for logits,
    // otherwise there is nothing to sample from and llama.cpp aborts.
    llama_pos pos = 0;
    for (int i = 0; i < n_prompt; i++) {
        int32_t idx = llama_batch_ext_add_token(batch, 0, toks[i]);
        if (idx < 0) {
            LOGE("prompt token refused at %d", i);
            llama_batch_ext_free(batch);
            return env->NewStringUTF("");
        }
        llama_batch_ext_set_pos(batch, idx, &pos);
        pos++;
    }
    llama_batch_ext_set_output_logits(batch, n_prompt - 1, true);
    LOGI("prompt tokens=%d", n_prompt);
    if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) {
        LOGE("prompt decode failed");
        llama_batch_ext_free(batch);
        return env->NewStringUTF("");
    }
    llama_batch_ext_clear(batch);

    auto sparams = llama_sampler_chain_default_params();
    llama_sampler *smpl = llama_sampler_chain_init(sparams);
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(0.9f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(0.7f));
    llama_sampler_chain_add(smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    std::string out;
    const auto t_start = std::chrono::steady_clock::now();
    int limit = maxTokens > 0 ? maxTokens : 256;
    for (int i = 0; i < limit; i++) {
        if (!llama_get_logits_ith(g_ctx, -1)) { LOGE("no logits to sample"); break; }
        llama_token id = llama_sampler_sample(smpl, g_ctx, -1);
        if (id == LLAMA_TOKEN_NULL) { LOGE("sampler gave no token"); break; }
        if (llama_vocab_is_eog(g_vocab, id)) break;
        char buf[256];
        int n = llama_token_to_piece(g_vocab, id, buf, sizeof(buf), 0, true);
        if (n > 0) out.append(buf, n);
        if (i == 0) {
            auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(
                std::chrono::steady_clock::now() - t_start).count();
            LOGI("first token after %lld ms", (long long) ms);
        }
        int32_t idx = llama_batch_ext_add_token(batch, 0, id);
        if (idx < 0) { LOGE("token refused at %d", i); break; }
        llama_batch_ext_set_pos(batch, idx, &pos);
        llama_batch_ext_set_output_logits(batch, idx, true);
        pos++;
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) { LOGE("decode failed at %d", i); break; }
        llama_batch_ext_clear(batch);
    }
    LOGI("generated %d chars", (int) out.size());
    llama_sampler_free(smpl);
    llama_batch_ext_free(batch);
    return env->NewStringUTF(out.c_str());
}

JNIEXPORT void JNICALL
Java_in_yugtools_yuglifepro_LlmService_nativeFree(JNIEnv *, jobject) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (g_ctx)   { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; g_vocab = nullptr; }
}

JNIEXPORT jboolean JNICALL
Java_in_yugtools_yuglifepro_LlmService_nativeReady(JNIEnv *, jobject) {
    return (g_ctx && g_model) ? JNI_TRUE : JNI_FALSE;
}

} // extern "C"
