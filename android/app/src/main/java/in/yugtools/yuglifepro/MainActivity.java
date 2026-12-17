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

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.util.ArrayList;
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

    private WebView web;
    private FrameLayout root;
    private View splash;
    private boolean revealed;
    private long startedAt;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private BiometricPrompt prompt;
    private BiometricPrompt.PromptInfo promptInfo;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        startedAt = SystemClock.uptimeMillis();
        super.onCreate(savedInstanceState);

        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        splash = getLayoutInflater().inflate(R.layout.activity_splash, root, false);
        root.addView(splash, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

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
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                Log.w(TAG, "load error: " + error.getDescription() + " for " + request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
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

        buildPrompt();

        runProbe(getIntent() == null ? null : getIntent().getStringExtra("ygprobe"));

        handler.postDelayed(() -> reveal("ceiling"), SPLASH_CEILING_MS);

        if (savedInstanceState == null) {
            web.loadUrl("file:///android_asset/www/index.html");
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
                answerBio(true, "");
            }

            @Override
            public void onAuthenticationError(int code, @NonNull CharSequence text) {
                answerBio(false, String.valueOf(text));
            }

            @Override
            public void onAuthenticationFailed() {
                /* one bad finger: the prompt stays open, he can try again */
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

    private void answerBio(boolean ok, String message) {
        String js = "window.YugBioResult && window.YugBioResult(" + (ok ? "true" : "false")
                + "," + JSONObject.quote(message) + ");";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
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

    private class Bridge {
        @JavascriptInterface
        public String call(String method, String arg) {
            try {
                if ("bioAvailable".equals(method)) return bioState();
                if ("bioUnlock".equals(method)) {
                    runOnUiThread(() -> prompt.authenticate(promptInfo));
                    return "{\"asked\":true}";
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
                if ("locationNow".equals(method)) {
                    return locationNow();
                }
                if ("notify".equals(method)) {
                    return postNotification(arg);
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
        JSONObject o = new JSONObject();
        try {
            boolean fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
            boolean coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
                    == android.content.pm.PackageManager.PERMISSION_GRANTED;
            if (!fine && !coarse) return null;
            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;
            Location best = null;
            String[] providers = new String[]{
                    LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER};
            for (String provider : providers) {
                Location l;
                try {
                    l = lm.getLastKnownLocation(provider);
                } catch (SecurityException e) {
                    continue;
                } catch (Exception e) {
                    continue;
                }
                if (l == null) continue;
                if (best == null || l.getTime() > best.getTime()) best = l;
            }
            if (best == null) return null;
            o.put("lat", best.getLatitude());
            o.put("lon", best.getLongitude());
            o.put("accuracy", best.hasAccuracy() ? best.getAccuracy() : 0);
            o.put("at", new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", java.util.Locale.US)
                    .format(new java.util.Date(best.getTime())));
        } catch (Exception e) {
            return null;
        }
        return o.toString();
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
                    Log.i("YugProbe", "location=" + String.valueOf(locationNow()));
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
