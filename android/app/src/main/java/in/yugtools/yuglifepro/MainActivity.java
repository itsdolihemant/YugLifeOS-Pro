package in.yugtools.yuglifepro;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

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
 * fingerprint (or the phone's own PIN) in front of anything the web app marks
 * as sensitive. The lock itself lives in the web app; this class only answers.
 */
public class MainActivity extends AppCompatActivity {

    private WebView web;
    private BiometricPrompt prompt;
    private BiometricPrompt.PromptInfo promptInfo;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "YugNative");

        buildPrompt();

        if (savedInstanceState == null) {
            web.loadUrl("file:///android_asset/www/index.html");
        } else {
            web.restoreState(savedInstanceState);
        }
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
