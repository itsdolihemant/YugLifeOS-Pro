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

// The model's own chat format, with a system turn and a user turn. Without it these
// small models carry on the text instead of answering it.
static std::string chat_prompt(const std::string & sys, const std::string & user) {
    const char * tmpl = g_model ? llama_model_chat_template(g_model, nullptr) : nullptr;
    llama_chat_message msgs[2];
    msgs[0].role = "system"; msgs[0].content = sys.c_str();
    msgs[1].role = "user";   msgs[1].content = user.c_str();
    std::vector<char> buf(8192);
    int n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int) buf.size());
    if (n > (int) buf.size()) {
        buf.resize(n);
        n = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), n);
    }
    std::string out;
    if (n <= 0) {
        LOGI("no chat template in the file, using the Qwen turn format");
        out = "<|im_start|>system\n" + sys + "<|im_end|>\n<|im_start|>user\n" + user +
              "<|im_end|>\n<|im_start|>assistant\n";
    } else {
        out.assign(buf.data(), n);
    }
    // Qwen3 thinks out loud before answering unless the thinking turn is already closed.
    // Open and close an empty one, so the first thing it writes is the answer.
    const std::string assist = "<|im_start|>assistant\n";
    if (out.size() >= assist.size() &&
        out.compare(out.size() - assist.size(), assist.size(), assist) == 0) {
        out += " thinking\n\n</think>\n\n";
    }
    return out;
}

// Returns the generated text, or an empty string when nothing usable came out.
JNIEXPORT jstring JNICALL
Java_in_yugtools_yuglifepro_LlmService_nativeGenerate(JNIEnv *env, jobject, jstring jsystem, jstring juser, jint maxTokens) {
    std::lock_guard<std::mutex> guard(g_lock);
    if (!g_ctx || !g_model) return env->NewStringUTF("");

    const char *sys_raw = env->GetStringUTFChars(jsystem, nullptr);
    const char *user_raw = env->GetStringUTFChars(juser, nullptr);
    if (!sys_raw || !user_raw) {
        if (sys_raw) env->ReleaseStringUTFChars(jsystem, sys_raw);
        if (user_raw) env->ReleaseStringUTFChars(juser, user_raw);
        return env->NewStringUTF("");
    }
    std::string sys(sys_raw), user(user_raw);
    env->ReleaseStringUTFChars(jsystem, sys_raw);
    env->ReleaseStringUTFChars(juser, user_raw);
    std::string p = chat_prompt(sys, user);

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
    llama_sampler_chain_add(smpl, llama_sampler_init_penalties(
        llama_vocab_n_tokens(g_vocab), 64, 1.1f, 0.0f, 0.0f));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(0.9f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(0.6f));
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
        if (n > 0) {
            std::string piece(buf, n);
            if (piece.find("<|im_end|>") != std::string::npos ||
                piece.find("<|endoftext|>") != std::string::npos ||
                piece.find("<end_of_turn>") != std::string::npos) break;
            out.append(piece);
        }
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
    // a thinking trace that slipped through never reaches the person
    size_t close = out.find("</think>");
    if (close != std::string::npos) out = out.substr(close + 8);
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
