package in.yugtools.yuglifepro;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * The page's way in to the on-device model.
 *
 * Downloads run here, in the app's own process, and are proven. The engine itself runs
 * in :llm (LlmService), so the model's memory cannot take the app down with it.
 */
public class LlmBridge {

    private static final String TAG = "YugLLM";
    private final Context ctx;
    private final WebView web;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean cancelDownload = false;
    private volatile String deleting = "";
    private android.os.PowerManager.WakeLock wake;

    private Messenger service;
    private volatile CountDownLatch bound = new CountDownLatch(1);
    private volatile boolean binding = false;

    public LlmBridge(Context ctx, WebView web) {
        this.ctx = ctx.getApplicationContext();
        this.web = web;
        bindEngine();
    }

    /** Bind, or bind again after the engine process went away. */
    private void bindEngine() {
        if (binding) return;
        binding = true;
        bound = new CountDownLatch(1);
        try {
            Intent i = new Intent(ctx, LlmService.class);
            ctx.bindService(i, new ServiceConnection() {
                @Override public void onServiceConnected(ComponentName n, IBinder b) {
                    service = new Messenger(b);
                    binding = false;
                    bound.countDown();
                }
                @Override public void onServiceDisconnected(ComponentName n) {
                    service = null;
                    binding = false;
                    Log.w(TAG, "the engine process went away");
                }
            }, Context.BIND_AUTO_CREATE);
        } catch (Throwable t) {
            Log.e(TAG, "could not bind the engine: " + t);
        }
    }

    /** One round trip to the engine process. Returns null when it could not answer. */
    private Bundle ask(int what, Bundle payload, long waitMs) {
        if (service == null) {
            bindEngine();
            try { bound.await(5, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
        }
        if (service == null) return null;
        final CountDownLatch done = new CountDownLatch(1);
        final Bundle[] out = new Bundle[1];
        Handler h = new Handler(Looper.getMainLooper()) {
            @Override public void handleMessage(Message msg) {
                out[0] = msg.getData();
                done.countDown();
            }
        };
        Message m = Message.obtain(null, what);
        if (payload != null) m.setData(payload);
        m.replyTo = new Messenger(h);
        try { service.send(m); } catch (RemoteException e) { return null; }
        try { done.await(waitMs, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) {}
        return out[0];
    }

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
        return true;   // the shell ships with the engine; ready() says whether a model is loaded
    }

    /** The version Android shows for this app: "2.0.6|7". The page prints it in Settings. */
    @JavascriptInterface
    public String appVersion() {
        try {
            android.content.pm.PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long code = (android.os.Build.VERSION.SDK_INT >= 28) ? pi.getLongVersionCode() : pi.versionCode;
            return (pi.versionName == null ? "" : pi.versionName) + "|" + code;
        } catch (Throwable t) {
            return "";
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
        deleting = id;
        cancelDownload = true;
        return removeEveryCopyOf(id);
    }

    /** Removes the model file, its partial file and any temporary copy of the same model. */
    private boolean removeEveryCopyOf(String id) {
        File dir = modelsDir();
        File[] files = dir.listFiles();
        boolean ok = true;
        String want = id.replaceAll("[^a-z0-9._-]", "_");
        if (files != null) {
            for (File f : files) {
                String name = f.getName();
                if (name.startsWith(want)) {
                    if (!f.delete()) ok = false;
                }
            }
        }
        File exact = modelFile(id);
        if (exact.exists() && !exact.delete()) ok = false;
        Log.i(TAG, "deleted " + id + " ok=" + ok + " left=" + listModels());
        return ok;
    }

    /** Every byte a model can leave behind, gone: partial files and files no model claims. */
    private long cleanupModels() {
        String[] known = {"qwen3-0.6b", "gemma3-1b", "qwen3-1.7b", "qwen3-4b"};
        File dir = modelsDir();
        File[] files = dir.listFiles();
        long freed = 0;
        if (files == null) return 0;
        for (File f : files) {
            String name = f.getName();
            boolean keep = false;
            for (String k : known) {
                if (name.equals(k + ".gguf")) keep = true;
            }
            if (!keep) {
                long len = f.length();
                if (f.delete()) freed += len;
            }
        }
        Log.i(TAG, "cleanup freed " + freed + " bytes; models now " + listModels());
        return freed;
    }

    /** What is in the model folder right now, for the log and for the page. */
    public String listModels() {
        File dir = modelsDir();
        File[] files = dir.listFiles();
        if (files == null) return "[]";
        StringBuilder b = new StringBuilder("[");
        for (File f : files) {
            if (b.length() > 1) b.append(',');
            b.append("{\"name\":").append(json(f.getName())).append(",\"bytes\":").append(f.length()).append('}');
        }
        return b.append(']').toString();
    }

    /** The bytes the model folder really holds right now, summed from the files. */
    @JavascriptInterface
    public long modelsBytes() {
        File[] files = modelsDir().listFiles();
        long total = 0;
        if (files != null) for (File f : files) total += f.length();
        return total;
    }

    @JavascriptInterface
    public long freeSpaceBytes() {
        return modelsDir().getUsableSpace();
    }

    /** Called once at start, before any model is used, so a broken download cannot keep the space. */
    public void cleanupOnStart() {
        pool.execute(this::cleanupModels);
    }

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

    /** Downloads (or resumes) the model. Progress comes back to JS as window.YugNativeProgress. */
    @JavascriptInterface
    public void download(String id, String url, long expectedBytes) {
        cancelDownload = false;
        deleting = "";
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
                if (code == 200 && have > 0) have = 0;
                long total = expectedBytes > 0 ? expectedBytes : c.getContentLength();
                try (InputStream in = c.getInputStream();
                     RandomAccessFile out = new RandomAccessFile(part, "rw")) {
                    out.seek(have);
                    byte[] buf = new byte[262144];
                    long written = have;
                    long lastReport = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelDownload || id.equals(deleting)) throw new IOException("cancelled");
                        out.write(buf, 0, n);
                        written += n;
                        if (written - lastReport > 1048576) {
                            lastReport = written;
                            report(id, written, total, "downloading");
                        }
                    }
                }
                if (done.exists()) done.delete();
                if (!part.renameTo(done)) throw new IOException("rename failed");
                report(id, done.length(), done.length(), "done");
            } catch (Throwable t) {
                if (id.equals(deleting)) {
                    // the user removed it while it ran: leave nothing behind
                    removeEveryCopyOf(id);
                    report(id, 0, expectedBytes, "error:cancelled");
                } else {
                    report(id, part.exists() ? part.length() : 0, expectedBytes, "error:" + t.getMessage());
                }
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

    /* ---------- the fallback way in: a model file already on the phone ---------- */

    public interface PickSink { void pick(String id); }
    private PickSink picker;
    private volatile String pendingImportId;

    public void setPicker(PickSink p) { picker = p; }

    /** The page asks for the phone's file picker; the answer comes back in onPicked. */
    @JavascriptInterface
    public void pickModel(String id) {
        pendingImportId = id;
        if (picker != null) picker.pick(id);
    }

    /** MainActivity hands the picker's answer here and the copy starts. */
    public void onPicked(boolean ok, android.net.Uri uri) {
        final String id = pendingImportId;
        pendingImportId = null;
        if (id == null) return;
        if (!ok || uri == null) { report(id, 0, 0, "error:import cancelled"); return; }
        holdAwake();
        pool.execute(() -> {
            File done = modelFile(id);
            File part = new File(done.getAbsolutePath() + ".part");
            try (InputStream in = ctx.getContentResolver().openInputStream(uri);
                 RandomAccessFile out = new RandomAccessFile(part, "rw")) {
                if (in == null) throw new IOException("cannot open the file");
                out.setLength(0);
                byte[] buf = new byte[262144];
                long written = 0, lastReport = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    written += n;
                    if (written - lastReport > 1048576) { lastReport = written; report(id, written, 0, "downloading"); }
                }
                if (done.exists()) done.delete();
                if (!part.renameTo(done)) throw new IOException("rename failed");
                report(id, done.length(), done.length(), "done");
            } catch (Throwable t) {
                report(id, part.exists() ? part.length() : 0, 0, "error:" + t.getMessage());
            } finally {
                releaseAwake();
            }
        });
    }

    /** Loads a model in the engine process. Small context and few threads on purpose. */
    @JavascriptInterface
    public boolean load(String id, int threads) {
        File f = modelFile(id);
        if (!f.exists()) return false;
        Bundle p = new Bundle();
        p.putString("path", f.getAbsolutePath());
        p.putInt("threads", threads > 0 ? threads : 2);
        p.putInt("ctx", 1024);
        Bundle r = ask(LlmService.MSG_LOAD, p, 120000);
        return r != null && r.getBoolean("ok", false);
    }

    @JavascriptInterface
    public boolean ready() {
        Bundle r = ask(LlmService.MSG_READY, null, 5000);
        return r != null && r.getBoolean("ok", false);
    }

    @JavascriptInterface
    public String generate(String system, String prompt, int maxTokens) {
        Bundle p = new Bundle();
        p.putString("system", system == null ? "" : system);
        p.putString("prompt", prompt);
        p.putInt("max", maxTokens > 0 ? maxTokens : 96);
        Bundle r = ask(LlmService.MSG_GENERATE, p, 180000);
        if (r == null) return "";
        String s = r.getString("text", "");
        return s == null ? "" : s;
    }

    @JavascriptInterface
    public void free() {
        ask(LlmService.MSG_FREE, null, 10000);
    }
}
