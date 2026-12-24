package in.yugtools.yuglifepro;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.result.ActivityResultLauncher;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.health.connect.client.PermissionController;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.Executor;

/**
 * The shell around the bundled web app. It serves assets/www, answers the
 * window.YugNative bridge the web app already speaks, and puts the phone's
 * fingerprint (or the phone's own PIN) in front of anything the web app marks as
 * sensitive. The lock itself lives in the web app; this class only answers.
 *
 * The branded splash stays up until the WebView has actually painted its first
 * frame, so nobody sees a white screen while 2.6 MB of assets are parsed. If the
 * page never reports a frame, a 20 second ceiling shows the app anyway rather
 * than trapping him on the splash.
 */
public class MainActivity extends AppCompatActivity {

    private static final String TAG = "YugSplash";
    private static final long SPLASH_CEILING_MS = 20000;

    /**
     * The only pages the build's own check may ask the shell to open, by exact name. Nothing
     * outside this list is reachable, there is no path to traverse, and the web page cannot ask
     * for it at all: this reads an Intent extra, and the bridge has no such method.
     */
    private static final java.util.Set<String> OPENABLE_PAGES = new java.util.HashSet<>(java.util.Arrays.asList(
            "index.html",
            "diary/index.html",
            "calculator/index.html",
            "calendar/index.html",
            "contacts/index.html",
            "finance/app.20261215p.html",
            "resume-builder/index.html",
            "site/worktime-pro/index.html",
            "site/yugmind-ai/index.html",
            "site/yugpdf/index.html",
            "vault/index.html"));

    private WebView web;
    private FrameLayout root;
    private View splash;
    private boolean revealed;
    private long startedAt;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private ActivityResultLauncher<Set<String>> healthLauncher;

    /** The last fingerprint answer, so a lost callback cannot turn a success into a password ask. */
    private volatile String lastBio = null;
    private static final String BIO_SEAL_ALIAS = "yug_bio_seal_v1";
    private static final String BIO_SEAL_PREF = "yug_bio_seal_v1";
    private volatile String lastSecret = null;
    private volatile boolean sealPending = false;

    private BiometricPrompt prompt;
    private BiometricPrompt.PromptInfo promptInfo;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        startedAt = SystemClock.uptimeMillis();
        super.onCreate(savedInstanceState);
        // first thing, before the WebView makes any files: was this app already here?
        noteVersionForUpdateNotice();

        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        splash = getLayoutInflater().inflate(R.layout.activity_splash, root, false);
        root.addView(splash, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        fileLauncher = registerForActivityResult(
                new androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult(),
                result -> {
                    android.net.Uri[] uris = null;
                    Intent data = result.getData();
                    if (result.getResultCode() == RESULT_OK && data != null) {
                        if (data.getClipData() != null) {
                            int n = data.getClipData().getItemCount();
                            uris = new android.net.Uri[n];
                            for (int i = 0; i < n; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
                        } else if (data.getData() != null) {
                            uris = new android.net.Uri[]{data.getData()};
                        }
                    }
                    if (fileCb != null) {
                        fileCb.onReceiveValue(uris);
                        fileCb = null;
                    }
                });

        ensurePreUpdateBackup();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                // the WebView has committed its first frame: drop the splash on the next one
                view.postOnAnimation(() -> reveal("first frame"));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // belt and braces for a WebView that never reports a committed frame
                view.evaluateJavascript(
                        "requestAnimationFrame(function(){document.title=document.title;});", null);
                view.postOnAnimation(() -> reveal("page finished"));
                showUpdateNoticeOnce();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                Log.w(TAG, "load error: " + error.getDescription() + " for " + request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                // Page messages reach logcat, so a check on the emulator can read a result
                // the page produced instead of guessing from a screenshot.
                Log.i("YugWeb", m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<android.net.Uri[]> cb,
                                             FileChooserParams params) {
                // The photo picker in Settings: hand the page's own chooser to Android and give
                // the answer straight back, so the picture never leaves the phone.
                fileCb = cb;
                try {
                    fileLauncher.launch(params.createIntent());
                    return true;
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                // The page's own geolocation (the weather card) is allowed exactly when the
                // app holds the location permission the user already granted at first open.
                boolean ok = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                        == android.content.pm.PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                        == android.content.pm.PackageManager.PERMISSION_GRANTED;
                callback.invoke(origin, ok, false);
            }
        });
        web.addJavascriptInterface(new Bridge(), "YugNative");
        llm = new LlmBridge(this, web);
        web.addJavascriptInterface(llm, "YugLLM");
        // The fallback way in: a model file the phone already has. The page asks for the picker,
        // the answer comes back here, and the copy into the model folder runs natively.
        modelLauncher = registerForActivityResult(
                new androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult(),
                result -> {
                    Intent data = result.getData();
                    boolean ok = result.getResultCode() == RESULT_OK && data != null && data.getData() != null;
                    if (llm != null) llm.onPicked(ok, ok ? data.getData() : null);
                });
        llm.cleanupOnStart();
        llm.setPicker(id -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try { modelLauncher.launch(i); } catch (Exception e) { Log.w(TAG, "model picker: " + e); }
        });

        buildPrompt();

        // Health Connect's own screen: Google asks which types may be read, and the answer
        // comes back here. Registered before the screen starts, as Android requires.
        healthLauncher = registerForActivityResult(
                PermissionController.createRequestPermissionResultContract(),
                granted -> {
                    StringBuilder sb = new StringBuilder("[");
                    if (granted != null) {
                        for (String g : granted) {
                            if (sb.length() > 1) sb.append(',');
                            sb.append(JSONObject.quote(g));
                        }
                    }
                    sb.append(']');
                    deliverHealth("{\"kind\":\"ask\",\"asked\":true,\"granted\":" + sb + "}");
                });

        runProbe(getIntent() == null ? null : getIntent().getStringExtra("ygprobe"));

        handler.postDelayed(() -> reveal("ceiling"), SPLASH_CEILING_MS);

        if (savedInstanceState == null) {
            // adb-only: open one bundled page directly, so the build can prove a tool loads
            // inside the installed app instead of relying on a tap landing on the right tile.
            String open = getIntent() == null ? null : getIntent().getStringExtra("ygopen");
            // adb-only: the on-device model self-test. It is a real page of the app, opened
            // with a flag the page reads, so the build can prove the engine answers.
            String test = getIntent() == null ? null : getIntent().getStringExtra("ygtest");
            if (test != null) {
                Log.i("YugOpen", "opening the model self-test");
                web.loadUrl("file:///android_asset/www/site/yugmind-ai/index.html?llmtest=1");
            } else if (open != null && OPENABLE_PAGES.contains(open)) {
                Log.i("YugOpen", "opening " + open);
                web.loadUrl("file:///android_asset/www/" + open);
            } else {
                web.loadUrl("file:///android_asset/www/index.html");
            }
        } else {
            web.restoreState(savedInstanceState);
            reveal("restored state");
        }
    }

    private void reveal(String path) {
        if (revealed) return;
        revealed = true;
        long ms = SystemClock.uptimeMillis() - startedAt;
        Log.i(TAG, "splash path=" + path + " first-paint-ms=" + ms);
        handler.removeCallbacksAndMessages(null);
        if (splash == null) return;
        final View going = splash;
        splash = null;
        going.animate().alpha(0f).setDuration(150).withEndAction(() -> {
            try {
                root.removeView(going);
            } catch (Exception ignored) {
            }
        });
    }

    private void buildPrompt() {
        Executor ex = ContextCompat.getMainExecutor(this);
        prompt = new BiometricPrompt(this, ex, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                if (sealPending) {
                    sealPending = false;
                    bioUnsealNow();
                }
                answerBio(true, "");
            }

            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence text) {
                Log.i("YugBio", "error code=" + code + " " + text);
                answerBio(false, String.valueOf(text));
            }

            @Override
            public void onAuthenticationFailed() {
                /* one bad finger: the prompt stays open, he can try again */
                Log.i("YugBio", "failed once, prompt stays open");
            }
        });

        int allowed = BiometricManager.Authenticators.BIOMETRIC_WEAK
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("YugLife OS")
                .setSubtitle("Unlock with your fingerprint or your phone PIN")
                .setAllowedAuthenticators(allowed)
                .build();
    }

    /** A position that was asked for now, delivered when it arrives. */
    private void deliverLocation(String json) {
        final String body = json == null ? "null" : json;
        runOnUiThread(() -> {
            if (web != null) {
                web.evaluateJavascript("window.YugLocationResult && window.YugLocationResult(" + body + ");", null);
            }
        });
    }

    /** Health answers arrive later than the call that asked for them, so they land here. */
    private void deliverHealth(String json) {
        final String body = json == null ? "{}" : json;
        Log.i("YugHealth", "answer " + body);
        runOnUiThread(() -> {
            if (web != null) {
                web.evaluateJavascript("window.YugHealthResult && window.YugHealthResult("
                        + JSONObject.quote(body) + ");", null);
            }
        });
    }

    private void answerBio(boolean ok, String message) {
        lastBio = ok ? "{\"ok\":true}" : "{\"ok\":false}";
        Log.i("YugBio", "answer ok=" + ok + " note=" + message);
        String js = "window.YugBioResult && window.YugBioResult(" + (ok ? "true" : "false")
                + "," + JSONObject.quote(message) + ");";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /** Seals the app's data key behind the phone's fingerprint. */
    private String bioSeal(String hex) {
        try {
            javax.crypto.SecretKey k = bioSealKey();
            javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, k);
            byte[] ct = c.doFinal(hex.getBytes("UTF-8"));
            byte[] iv = c.getIV();
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            out.write(iv);
            out.write(ct);
            String b64 = android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
            getSharedPreferences("yuglife", MODE_PRIVATE).edit().putString(BIO_SEAL_PREF, b64).apply();
            Log.i("YugBio", "sealed the data key behind the fingerprint");
            return "{\"ok\":true}";
        } catch (Exception e) {
            Log.i("YugBio", "seal failed " + e);
            return "{\"ok\":false}";
        }
    }

    /** Opens the sealed key. Needs a fresh successful touch; fails safe otherwise. */
    private boolean bioUnsealNow() {
        lastSecret = null;
        try {
            String b64 = getSharedPreferences("yuglife", MODE_PRIVATE).getString(BIO_SEAL_PREF, null);
            if (b64 == null) return false;
            byte[] all = android.util.Base64.decode(b64, android.util.Base64.NO_WRAP);
            if (all.length < 13) return false;
            javax.crypto.SecretKey k = bioSealKey();
            javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            c.init(javax.crypto.Cipher.DECRYPT_MODE, k, new javax.crypto.spec.GCMParameterSpec(128, all, 0, 12));
            byte[] pt = c.doFinal(all, 12, all.length - 12);
            lastSecret = new String(pt, "UTF-8");
            Log.i("YugBio", "sealed key released after a good touch");
            return true;
        } catch (Exception e) {
            Log.i("YugBio", "unseal failed, the password card is the way in: " + e);
            lastSecret = null;
            return false;
        }
    }

    private javax.crypto.SecretKey bioSealKey() throws Exception {
        java.security.KeyStore ks = java.security.KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(BIO_SEAL_ALIAS)) return (javax.crypto.SecretKey) ks.getKey(BIO_SEAL_ALIAS, null);
        javax.crypto.KeyGenerator kg = javax.crypto.KeyGenerator.getInstance("AES", "AndroidKeyStore");
        kg.init(new android.security.keystore.KeyGenParameterSpec.Builder(
                BIO_SEAL_ALIAS,
                android.security.keystore.KeyProperties.PURPOSE_ENCRYPT | android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                .setUserAuthenticationRequired(true)
                .setUserAuthenticationValidityDurationSeconds(30)
                .build());
        return kg.generateKey();
    }

    private String bioState() {
        BiometricManager bm = BiometricManager.from(this);
        int can = bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        JSONObject o = new JSONObject();
        try {
            o.put("available", can == BiometricManager.BIOMETRIC_SUCCESS);
            o.put("code", can);
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    /** Is a fingerprint actually set up on this device? Used to grey the switch, not hide it. */
    private String bioEnrolledState() {
        BiometricManager bm = BiometricManager.from(this);
        int can = bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK);
        JSONObject o = new JSONObject();
        try {
            o.put("enrolled", can == BiometricManager.BIOMETRIC_SUCCESS);
            o.put("code", can);
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    private ActivityResultLauncher<Intent> fileLauncher;
    private ActivityResultLauncher<Intent> modelLauncher;
    private LlmBridge llm;
    private android.webkit.ValueCallback<android.net.Uri[]> fileCb;

    private class Bridge {
        @JavascriptInterface
        public String call(String method, String arg) {
            try {
                if ("bioAvailable".equals(method)) return bioState();
                if ("bioEnrolled".equals(method)) return bioEnrolledState();
                if ("bioUnlock".equals(method)) {
                    lastBio = null;
                    Log.i("YugBio", "prompt asked");
                    runOnUiThread(() -> prompt.authenticate(promptInfo));
                    return "{\"asked\":true}";
                }
                if ("bioResult".equals(method)) {
                    return lastBio;
                }
                if ("bioSeal".equals(method)) {
                    return bioSeal(arg == null ? "" : arg);
                }
                if ("bioUnseal".equals(method)) {
                    lastBio = null;
                    lastSecret = null;
                    sealPending = true;
                    Log.i("YugBio", "prompt asked to release the sealed key");
                    runOnUiThread(() -> prompt.authenticate(promptInfo));
                    return "{\"asked\":true}";
                }
                if ("bioSecret".equals(method)) {
                    String dek = lastSecret;
                    lastSecret = null;
                    if (dek == null) return "{\"ok\":false}";
                    JSONObject o = new JSONObject();
                    o.put("ok", true);
                    o.put("dek", dek);
                    return o.toString();
                }
                if ("permission".equals(method)) {
                    String p = Manifest.permission.INTERNET;
                    if ("ACTIVITY_RECOGNITION".equals(arg)) p = Manifest.permission.ACTIVITY_RECOGNITION;
                    if ("LOCATION".equals(arg)) p = Manifest.permission.ACCESS_FINE_LOCATION;
                    if ("POST_NOTIFICATIONS".equals(arg)) p = Manifest.permission.POST_NOTIFICATIONS;
                    if ("CAMERA".equals(arg)) p = Manifest.permission.CAMERA;
                    boolean granted = checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED;
                    return "{\"granted\":" + granted + ",\"state\":\"" + (granted ? "granted" : "missing") + "\"}";
                }
                if ("askPermissions".equals(method)) {
                    String[] parts = arg == null ? new String[0] : arg.split(",");
                    ArrayList<String> want = new ArrayList<>();
                    for (String part : parts) {
                        String t = part.trim();
                        if (t.isEmpty()) continue;
                        if ("ACTIVITY_RECOGNITION".equals(t)) want.add(Manifest.permission.ACTIVITY_RECOGNITION);
                        else if ("LOCATION".equals(t)) want.add(Manifest.permission.ACCESS_FINE_LOCATION);
                        else if ("POST_NOTIFICATIONS".equals(t) && Build.VERSION.SDK_INT >= 33)
                            want.add(Manifest.permission.POST_NOTIFICATIONS);
                        else if ("CAMERA".equals(t)) want.add(Manifest.permission.CAMERA);
                    }
                    if (!want.isEmpty()) requestPermissions(want.toArray(new String[0]), 41);
                    return "{\"asked\":true}";
                }
                if ("healthStatus".equals(method)) {
                    String st = HealthRead.INSTANCE.statusJson(MainActivity.this);
                    Log.i("YugHealth", "status " + st);
                    return st;
                }
                if ("healthGranted".equals(method)) {
                    HealthRead.INSTANCE.granted(MainActivity.this, MainActivity.this::deliverHealth);
                    return "{\"asked\":true}";
                }
                if ("healthAsk".equals(method)) {
                    Log.i("YugHealth", "ask: opening the Health Connect permission screen");
                    runOnUiThread(() -> {
                        if (healthLauncher != null) {
                            healthLauncher.launch(new HashSet<>(HealthRead.INSTANCE.getPermissions()));
                        }
                    });
                    return "{\"asked\":true}";
                }
                if ("healthRead".equals(method)) {
                    int hours = 24;
                    try {
                        if (arg != null && !arg.trim().isEmpty()) hours = Integer.parseInt(arg.trim());
                    } catch (Exception ignored) {
                    }
                    Log.i("YugHealth", "read hours=" + hours);
                    HealthRead.INSTANCE.read(MainActivity.this, hours, MainActivity.this::deliverHealth);
                    return "{\"asked\":true}";
                }
                if ("openHealthConnect".equals(method)) {
                    // Health Connect is not installed: send him to the Play Store app that provides it.
                    Intent store = new Intent(Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=com.google.android.apps.healthdata"));
                    store.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        startActivity(store);
                    } catch (Exception e) {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(
                                "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata")));
                    }
                    return "{\"opened\":true}";
                }
                if ("saveBackup".equals(method)) {
                    try {
                        org.json.JSONObject in = new org.json.JSONObject(arg == null ? "{}" : arg);
                        return saveBackupFile(in.optString("name", "YugLife-backup.json"), in.optString("text", ""));
                    } catch (Exception e) {
                        return "{\"saved\":false,\"why\":" + JSONObject.quote(String.valueOf(e)) + "}";
                    }
                }
                if ("openFile".equals(method)) {
                    try {
                        Intent v = new Intent(Intent.ACTION_VIEW);
                        v.setDataAndType(Uri.parse(arg == null ? "" : arg.trim()), "application/json");
                        v.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(v);
                        return "{\"opened\":true}";
                    } catch (Exception e) {
                        return "{\"opened\":false}";
                    }
                }
                if ("updatedNow".equals(method)) {
                    return "{\"updated\":" + firstOpenAfterUpdate + "}";
                }
                if ("openUrl".equals(method)) {
                    // The phone's own browser downloads a model file when the app's downloader cannot.
                    try {
                        Intent v = new Intent(Intent.ACTION_VIEW, Uri.parse(arg == null ? "" : arg.trim()));
                        v.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(v);
                        return "{\"opened\":true}";
                    } catch (Exception e) {
                        return "{\"opened\":false}";
                    }
                }
                if ("locationNow".equals(method)) {
                    return locationNow();
                }
                if ("locationGet".equals(method)) {
                    locationGet(MainActivity.this::deliverLocation);
                    return "{\"asked\":true}";
                }
                if ("notify".equals(method)) {
                    return postNotification(arg);
                }
                if ("scheduleNotify".equals(method)) {
                    int n = ReminderScheduler.apply(MainActivity.this, arg);
                    return "{\"scheduled\":" + n + "}";
                }
                if ("cancelNotify".equals(method)) {
                    ReminderScheduler.cancelAll(MainActivity.this);
                    return "{\"cancelled\":true}";
                }
                if ("openAppSettings".equals(method)) {
                    Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                    return "{\"opened\":true}";
                }
            } catch (Exception e) {
                return null;
            }
            return null; /* a method this shell does not have: the web app falls back */
        }
    }

    /** The last position the phone already knows, as the bridge's locationNow contract expects. */
    private String locationNow() {
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) return null;
        return locJson(lastKnown());
    }

    private Location lastKnown() {
        try {
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;
            Location best = null;
            String[] providers = new String[]{
                    LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER};
            for (String provider : providers) {
                Location l;
                try {
                    l = lm.getLastKnownLocation(provider);
                } catch (Exception e) {
                    continue;
                }
                if (l == null) continue;
                if (best == null || l.getTime() > best.getTime()) best = l;
            }
            return best;
        } catch (Exception e) {
            return null;
        }
    }

    private String locJson(Location l) {
        if (l == null) return null;
        JSONObject o = new JSONObject();
        try {
            o.put("lat", l.getLatitude());
            o.put("lon", l.getLongitude());
            o.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : 0);
            o.put("at", new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", java.util.Locale.US)
                    .format(new java.util.Date(l.getTime())));
            o.put("fresh", false);
        } catch (Exception e) {
            return null;
        }
        return o.toString();
    }

    /**
     * A position asked for now rather than the one already cached: the first open on a
     * new phone has nothing cached. Waits at most 12 seconds, then answers with whatever
     * the phone already knows, or nothing at all rather than a made-up place.
     */
    private void locationGet(JsonCb cb) {
        boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (!fine && !coarse) {
            cb.done(null);
            return;
        }
        final LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            cb.done(locJson(lastKnown()));
            return;
        }
        final String provider = fine ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        final boolean[] settled = {false};
        final Handler main = new Handler(Looper.getMainLooper());
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                lm.getCurrentLocation(provider, null, ContextCompat.getMainExecutor(this), loc -> {
                    synchronized (settled) {
                        if (settled[0]) return;
                        settled[0] = true;
                    }
                    String json = locJson(loc);
                    if (json == null) json = locJson(lastKnown());
                    cb.done(json);
                });
            } catch (Exception e) {
                cb.done(locJson(lastKnown()));
                return;
            }
        } else {
            cb.done(locJson(lastKnown()));
            return;
        }
        main.postDelayed(() -> {
            synchronized (settled) {
                if (settled[0]) return;
                settled[0] = true;
            }
            cb.done(locJson(lastKnown()));
        }, 12000);
    }

    /**
     * Keep a copy of what is already on the phone before this build touches anything.
     *
     * The web app keeps its records in the WebView's own storage. Copying that folder once, on
     * the first run after an update, means a bad update can never cost him his data: the copy
     * stays in the app's folder and is never deleted. A first install has nothing to copy.
     */
    /** True on the first open after an update: the phone ran a different version before this one. */
    private boolean firstOpenAfterUpdate = false;
    /** The notice is owed for the whole app process: the page can load more than once per launch,
     *  and the second load must not be told there was no update. */
    private static boolean updateNoticeOwed = false;

    private void noteVersionForUpdateNotice() {
        try {
            int now = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            // Was the app already here before this launch? Check before anything of ours creates files.
            java.io.File dataDir = getFilesDir().getParentFile();
            boolean hadData = dataDir != null && (new java.io.File(dataDir, "app_webview").exists()
                    || new java.io.File(dataDir, "shared_prefs").exists()
                    || new java.io.File(dataDir, "databases").exists());
            android.content.SharedPreferences sp = getSharedPreferences("ylp_update", MODE_PRIVATE);
            int last = sp.getInt("versionCode", -1);
            // a build that never recorded its version still counts: the data says the app was used
            firstOpenAfterUpdate = (last != -1) ? (last != now) : hadData;
            if (firstOpenAfterUpdate) updateNoticeOwed = true;
            if (updateNoticeOwed) firstOpenAfterUpdate = true;
            sp.edit().putInt("versionCode", now).apply();
            Log.i(TAG, "version code " + now + ", last " + last + ", first open after update " + firstOpenAfterUpdate);
        } catch (Exception e) {
            Log.w(TAG, "version check: " + e);
        }
    }

    /**
     * The one short line after an update.
     *
     * It used to be a bar the page drew over itself. The page logged that the bar existed, but it
     * never appeared on the phone's screen, so he never saw it. Android's own toast is drawn by
     * the system above the app: it cannot be covered by the page and it needs no layout.
     * Once per launch, and only when the phone ran an older version before this one.
     */
    private void showUpdateNoticeOnce() {
        if (!updateNoticeOwed) return;
        updateNoticeOwed = false;
        try {
            android.widget.Toast.makeText(this, "New version installed.", android.widget.Toast.LENGTH_LONG).show();
            Log.i(TAG, "update notice shown");
        } catch (Exception e) {
            Log.w(TAG, "update notice: " + e);
        }
    }

    /** Writes the backup where he can see it: Documents/YugLife OS/Backup, no storage permission. */
    private String saveBackupFile(String name, String text) {
        try {
            byte[] bytes = text.getBytes("UTF-8");
            String folder = "Documents/YugLife OS/Backup";
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/json");
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, folder);
                Uri uri = getContentResolver().insert(android.provider.MediaStore.Files.getContentUri("external"), v);
                if (uri == null) throw new java.io.IOException("the phone refused the file");
                try (java.io.OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new java.io.IOException("cannot open the file");
                    out.write(bytes);
                }
                // read it back before saying anything: a message about a file that is not there is a lie
                long back = 0;
                try (java.io.InputStream in = getContentResolver().openInputStream(uri)) {
                    if (in == null) throw new java.io.IOException("cannot read it back");
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) back += n;
                }
                if (back != bytes.length) {
                    Log.w(TAG, "backup verify failed: wrote " + back + " of " + bytes.length);
                    return "{\"saved\":false,\"why\":" + JSONObject.quote("the phone stored " + back + " of " + bytes.length + " bytes") + "}";
                }
                Log.i(TAG, "backup saved and read back from " + folder + "/" + name + " bytes=" + back);
                return "{\"saved\":true,\"verified\":true,\"bytes\":" + back + ",\"folder\":" + JSONObject.quote(folder) + ",\"name\":" + JSONObject.quote(name) + ",\"uri\":" + JSONObject.quote(uri.toString()) + "}";
            }
            java.io.File dir = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS), "YugLife OS/Backup");
            if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("cannot make the folder");
            java.io.File f = new java.io.File(dir, name);
            try (java.io.FileOutputStream out = new java.io.FileOutputStream(f)) { out.write(bytes); }
            if (f.length() != bytes.length) {
                Log.w(TAG, "backup verify failed on " + f.getAbsolutePath() + ": " + f.length() + " of " + bytes.length);
                return "{\"saved\":false,\"why\":" + JSONObject.quote("the file holds " + f.length() + " of " + bytes.length + " bytes") + "}";
            }
            Log.i(TAG, "backup saved and checked at " + f.getAbsolutePath() + " bytes=" + f.length());
            return "{\"saved\":true,\"verified\":true,\"bytes\":" + f.length() + ",\"folder\":" + JSONObject.quote(folder) + ",\"name\":" + JSONObject.quote(name) + ",\"uri\":" + JSONObject.quote(Uri.fromFile(f).toString()) + "}";
        } catch (Exception e) {
            Log.w(TAG, "backup save failed: " + e);
            return "{\"saved\":false,\"why\":" + JSONObject.quote(String.valueOf(e)) + "}";
        }
    }

    /** Runs off the main thread: copying the WebView data can take seconds and must never
     *  freeze the first screen after an update (that showed up as "isn't responding"). */
    private void ensurePreUpdateBackup() {
        new Thread(() -> {
            try { doPreUpdateBackup(); } catch (Throwable t) { Log.w(TAG, "pre-update backup: " + t); }
        }, "ylp-preupdate").start();
    }

    private void doPreUpdateBackup() {
        try {
            java.io.File dataDir = getFilesDir().getParentFile();
            if (dataDir == null) return;
            java.io.File dir = new java.io.File(getFilesDir(), "pre-update-backup");
            java.io.File marker = new java.io.File(dir, "taken.txt");
            if (marker.exists()) return;
            java.io.File webview = new java.io.File(dataDir, "app_webview");
            java.io.File prefs = new java.io.File(dataDir, "shared_prefs");
            if (!webview.exists() && !prefs.exists()) return;
            if (!dir.exists() && !dir.mkdirs()) return;
            copyTree(webview, new java.io.File(dir, "app_webview"));
            copyTree(prefs, new java.io.File(dir, "shared_prefs"));
            java.io.FileOutputStream fos = new java.io.FileOutputStream(marker);
            fos.write(("Backup of the data that was already on this phone, taken before this "
                    + "version first opened. Kept on purpose.\n" + new java.util.Date() + "\n").getBytes());
            fos.close();
            Log.i(TAG, "pre-update backup taken in " + dir);
        } catch (Exception e) {
            Log.w(TAG, "pre-update backup failed: " + e);
        }
    }

    private void copyTree(java.io.File from, java.io.File to) {
        if (from == null || !from.exists()) return;
        if (from.isDirectory()) {
            if (!to.exists() && !to.mkdirs()) return;
            java.io.File[] kids = from.listFiles();
            if (kids == null) return;
            for (java.io.File k : kids) copyTree(k, new java.io.File(to, k.getName()));
        } else {
            try (java.io.FileInputStream in = new java.io.FileInputStream(from);
                 java.io.FileOutputStream out = new java.io.FileOutputStream(to)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            } catch (Exception ignored) {}
        }
    }

    /** "title|body" as the bridge sends it. One channel, so nothing piles up in Settings. */
    private String postNotification(String arg) {
        try {
            String title = "YugLife OS";
            String body = "";
            if (arg != null) {
                int bar = arg.indexOf('|');
                if (bar >= 0) {
                    title = arg.substring(0, bar);
                    body = arg.substring(bar + 1);
                } else {
                    body = arg;
                }
            }
            if (title.trim().isEmpty()) title = "YugLife OS";
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return null;
            String channelId = "yuglife";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = nm.getNotificationChannel(channelId);
                if (ch == null) {
                    ch = new NotificationChannel(channelId, "Reminders and air alerts",
                            NotificationManager.IMPORTANCE_DEFAULT);
                    ch.setDescription("Reminders you set, and the air quality warning.");
                    nm.createNotificationChannel(ch);
                }
            }
            if (Build.VERSION.SDK_INT >= 33
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "{\"shown\":false,\"reason\":\"permission\"}";
            }
            Intent open = new Intent(this, MainActivity.class);
            open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent tap = PendingIntent.getActivity(this, 0, open, flags);
            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(this, channelId)
                    : new Notification.Builder(this);
            b.setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setAutoCancel(true)
                    .setContentIntent(tap);
            nm.notify((int) (System.currentTimeMillis() % 100000), b.build());
            return "{\"shown\":true}";
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * A probe used only by the build's own emulator run: it calls exactly the two
     * methods the page's bridge calls and writes the answer to the log, so the
     * location and notification paths are proven on a real install. Nothing is
     * drawn on screen and a normal launch never reaches it.
     */
    private void runProbe(String what) {
        if (what == null) return;
        final String kind = what;
        Log.i("YugProbe", "start " + kind);
        new Thread(() -> {
            try {
                if ("location".equals(kind) || "both".equals(kind)) {
                    Log.i("YugProbe", "locationNow=" + String.valueOf(locationNow()));
                    locationGet(json -> Log.i("YugProbe", "locationGet=" + String.valueOf(json)));
                }
                if ("notify".equals(kind) || "both".equals(kind)) {
                    Log.i("YugProbe", "notify=" + String.valueOf(postNotification(
                            "Air quality alert|Delhi NCR air is unhealthy today. Keep the windows shut.")));
                }
            } catch (Throwable t) {
                Log.i("YugProbe", "probe failed: " + t);
            }
        }, "yugprobe").start();
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }
}
