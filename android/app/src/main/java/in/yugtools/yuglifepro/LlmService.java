package in.yugtools.yuglifepro;

import android.app.Service;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.util.Log;

/**
 * Hosts the on-device model in its own process (:llm).
 *
 * Why a separate process: a 0.4 GB model plus its context is a lot of memory. In the
 * app's own process, running out of memory takes the whole app down with it - the user
 * sees the app close. Here the engine lives alone: if it is killed, the app stays open
 * and can say so in words.
 */
public class LlmService extends Service {

    static final String TAG = "YugLLM";
    static final int MSG_LOAD = 1;
    static final int MSG_GENERATE = 2;
    static final int MSG_READY = 3;
    static final int MSG_FREE = 4;
    static final int MSG_MEMORY = 5;

    private static boolean loaded = false;

    private native boolean nativeLoad(String path, int threads, int ctx);
    private native String nativeGenerate(String system, String user, int maxTokens);
    private native void nativeFree();
    private native boolean nativeReady();

    static {
        try {
            System.loadLibrary("yugllm");
        } catch (Throwable t) {
            Log.e(TAG, "library did not load: " + t);
        }
    }

    /* What the engine costs, in words a log can hold. */
    private String memoryLine(String when) {
        try {
            android.os.Debug.MemoryInfo mi = new android.os.Debug.MemoryInfo();
            android.os.Debug.getMemoryInfo(mi);
            long pssKb = mi.getTotalPss();
            Runtime r = Runtime.getRuntime();
            long heapMb = (r.totalMemory() - r.freeMemory()) / (1024 * 1024);
            return when + " pssMb=" + (pssKb / 1024) + " heapMb=" + heapMb;
        } catch (Throwable t) {
            return when + " memory unknown";
        }
    }

    private final Messenger messenger = new Messenger(new Handler(msg -> {
        Message reply = Message.obtain();
        reply.what = msg.what;
        Bundle b = new Bundle();
        try {
            switch (msg.what) {
                case MSG_LOAD: {
                    String path = msg.getData().getString("path");
                    int threads = msg.getData().getInt("threads", 2);
                    int ctx = msg.getData().getInt("ctx", 1024);
                    Log.i(TAG, memoryLine("before load"));
                    boolean ok = false;
                    try { ok = nativeLoad(path, threads, ctx); } catch (Throwable t) { Log.e(TAG, "load threw: " + t); }
                    loaded = ok;
                    Log.i(TAG, memoryLine("after load") + " ok=" + ok);
                    b.putBoolean("ok", ok);
                    break;
                }
                case MSG_GENERATE: {
                    String prompt = msg.getData().getString("prompt");
                    String system = msg.getData().getString("system");
                    int max = msg.getData().getInt("max", 96);
                    if (system == null) system = "";
                    String out = "";
                    try { out = nativeGenerate(system, prompt, max); } catch (Throwable t) { Log.e(TAG, "generate threw: " + t); }
                    Log.i(TAG, memoryLine("after generate") + " chars=" + out.length());
                    b.putString("text", out);
                    break;
                }
                case MSG_READY: {
                    boolean ok = false;
                    try { ok = nativeReady(); } catch (Throwable t) { ok = false; }
                    b.putBoolean("ok", ok && loaded);
                    break;
                }
                case MSG_FREE: {
                    try { nativeFree(); } catch (Throwable t) {}
                    loaded = false;
                    break;
                }
                case MSG_MEMORY: {
                    b.putString("line", memoryLine("now"));
                    break;
                }
                default:
                    break;
            }
        } catch (Throwable t) {
            Log.e(TAG, "message failed: " + t);
        }
        reply.setData(b);
        try { msg.replyTo.send(reply); } catch (RemoteException | NullPointerException e) { /* caller gone */ }
        return true;
    }));

    @Override
    public IBinder onBind(Intent intent) {
        return messenger.getBinder();
    }

    @Override
    public void onDestroy() {
        try { nativeFree(); } catch (Throwable t) {}
        loaded = false;
        super.onDestroy();
    }
}
