package in.yugtools.yuglifepro;

import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

/**
 * Health Connect shows this when someone taps YugLife OS in its list of apps.
 * It says, in plain words, what the app reads and what it never does.
 */
public class HealthRationaleActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(56, 72, 56, 56);
        box.setBackgroundColor(Color.WHITE);

        box.addView(line("YugLife OS and your health data", 24, Color.parseColor("#0F172A"), true));
        box.addView(line("YugLife OS reads six things from Health Connect, and only when you allow them: "
                + "steps, sleep, heart rate, calories burned, distance, and workouts.", 16, Color.parseColor("#334155"), false));
        box.addView(line("It never writes anything into Health Connect, and nothing it reads leaves your phone.",
                16, Color.parseColor("#334155"), false));
        box.addView(line("If you turn a permission off, the app says so plainly and the rest of the app keeps working.",
                16, Color.parseColor("#334155"), false));

        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
    }

    private TextView line(String text, int sp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextSize(sp);
        v.setTextColor(color);
        v.setGravity(Gravity.START);
        v.setPadding(0, 0, 0, 28);
        if (bold) v.setTypeface(v.getTypeface(), android.graphics.Typeface.BOLD);
        return v;
    }
}
