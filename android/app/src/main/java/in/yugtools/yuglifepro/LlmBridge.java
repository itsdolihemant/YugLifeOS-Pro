package in.yugtools.yuglifepro;

import android.content.Context;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Bridge for the on-device model: downloads the GGUF file into the app's own folder
 * (with resume), then runs it through llama.cpp.
 *
 * The model file never leaves the phone. Nothing here talks to a server except the
 * one download the user asked for.
 */
public class LlmBridge {

    private final Context ctx;
    private final WebView web;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private volatile boolean cancelDownload = false;
    private android.os.PowerManager.WakeLock wake;

    static {
        try {
            System.loadLibrary("yugllm");
        } catch (Throwable t) {
            // No native library in this build: the JS side falls back to its own storage.
        }
    }

    public LlmBridge(Context ctx, WebView web) {
        this.ctx = ctx.getApplicationContext();
        this.web = web;
    }

    private native boolean nativeLoad(String path, int threads);
    private native String nativeGenerate(String prompt, int maxTokens);
    private native void nativeFree();
    private native boolean nativeReady();

    private File modelsDir() {
        File d = new File(ctx.getFilesDir(), "models");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private File modelFile(String id) {
        return new File(modelsDir(), id.replaceAll("[^a-z0-9._-]", "_") + ".gguf");
    }

    @JavascriptInterface
    public boolean nativeAvailable() {
        try {
            return nativeReady() || true; // class loaded, so the library is there
        } catch (Throwable t) {
            return false;
        }
    }

    @JavascriptInterface
    public long modelBytes(String id) {
        File f = modelFile(id);
        return f.exists() ? f.length() : 0;
    }

    @JavascriptInterface
    public boolean hasModel(String id) {
        return modelFile(id).length() > 0;
    }

    @JavascriptInterface
    public boolean deleteModel(String id) {
        File f = modelFile(id);
        File p = new File(f.getAbsolutePath() + ".part");
        boolean a = !f.exists() || f.delete();
        boolean b = !p.exists() || p.delete();
        return a && b;
    }

    /** Downloads (or resumes) the model. Progress comes back to JS as window.YugNativeProgress. */
    /* Keep the phone awake for the length of the download, so a long one is not killed
       when the screen sleeps. Released in the finally block, whatever happens. */
    private void holdAwake() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            wake = pm.newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "YugLifeOS:model");
            wake.setReferenceCounted(false);
            wake.acquire(60 * 60 * 1000L);
        } catch (Throwable t) { wake = null; }
    }
    private void releaseAwake() {
        try { if (wake != null && wake.isHeld()) wake.release(); } catch (Throwable t) {}
        wake = null;
    }

    @JavascriptInterface
    public void download(String id, String url, long expectedBytes) {
        cancelDownload = false;
        holdAwake();
        pool.execute(() -> {
            File part = new File(modelFile(id).getAbsolutePath() + ".part");
            File done = modelFile(id);
            long have = part.exists() ? part.length() : 0;
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(20000);
                c.setReadTimeout(30000);
                if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
                c.connect();
                int code = c.getResponseCode();
                if (code != 200 && code != 206) throw new IOException("http " + code);
                if (code == 200 && have > 0) have = 0; // server ignored the range: start over
                long total = expectedBytes > 0 ? expectedBytes : c.getContentLength();
                try (InputStream in = c.getInputStream();
                     RandomAccessFile out = new RandomAccessFile(part, "rw")) {
                    out.seek(have);
                    byte[] buf = new byte[262144];
                    long written = have;
                    long lastReport = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelDownload) throw new IOException("cancelled");
                        out.write(buf, 0, n);
                        written += n;
                        if (written - lastReport > 1048576) { // report about once a MB
                            lastReport = written;
                            report(id, written, total, "downloading");
                        }
                    }
                }
                if (done.exists()) done.delete();
                if (!part.renameTo(done)) throw new IOException("rename failed");
                report(id, done.length(), done.length(), "done");
            } catch (Throwable t) {
                report(id, part.exists() ? part.length() : 0, expectedBytes, "error:" + t.getMessage());
            } finally {
                if (c != null) c.disconnect();
                releaseAwake();
            }
        });
    }

    private void report(String id, long done, long total, String state) {
        final String js = "window.YugNativeProgress&&window.YugNativeProgress(" +
                json(id) + "," + done + "," + total + "," + json(state) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    private static String json(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder("\"");
        for (char ch : s.toCharArray()) {
            switch (ch) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                default: if (ch < 0x20) b.append(String.format("\\u%04x", (int) ch)); else b.append(ch);
            }
        }
        return b.append('"').toString();
    }

    @JavascriptInterface
    public void cancel() {
        cancelDownload = true;
    }

    @JavascriptInterface
    public boolean load(String id, int threads) {
        File f = modelFile(id);
        if (!f.exists()) return false;
        try {
            return nativeLoad(f.getAbsolutePath(), threads);
        } catch (Throwable t) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean ready() {
        try {
            return nativeReady();
        } catch (Throwable t) {
            return false;
        }
    }

    @JavascriptInterface
    public String generate(String prompt, int maxTokens) {
        try {
            return nativeGenerate(prompt, maxTokens);
        } catch (Throwable t) {
            return "";
        }
    }

    @JavascriptInterface
    public void free() {
        try {
            nativeFree();
        } catch (Throwable t) {
        }
    }
}
