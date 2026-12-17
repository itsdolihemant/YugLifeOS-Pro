package in.yugtools.yuglifepro;

import android.content.Intent;
import android.os.Bundle;

import androidx.appcompat.app.AppCompatActivity;

/**
 * The launcher screen. It does no work: it hands straight over to the app, whose
 * own branded splash stays up until the web page has painted its first frame.
 */
public class SplashActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Intent next = new Intent(SplashActivity.this, MainActivity.class);
        if (getIntent() != null && getIntent().getStringExtra("ygprobe") != null) {
            next.putExtra("ygprobe", getIntent().getStringExtra("ygprobe"));
        }
        if (getIntent() != null && getIntent().getStringExtra("ygopen") != null) {
            next.putExtra("ygopen", getIntent().getStringExtra("ygopen"));
        }
        startActivity(next);
        finish();
    }
}
