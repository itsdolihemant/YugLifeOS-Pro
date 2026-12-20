package in.yugtools.yuglifepro;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Holds the reminder and task alarms the web app asked for.
 *
 * The web layer decides when a nudge should arrive and what it says, in the language the app is
 * set to; this class only carries that plan out. The whole plan is kept in preferences so that a
 * tap on OK can cancel every remaining nudge for that one item, and so that a reboot can put the
 * alarms back without the page being open.
 */
final class ReminderScheduler {

    static final String PREFS = "yug_notify";
    static final String PLAN = "plan";
    static final String ACTION_FIRE = "in.yugtools.yuglifepro.REMIND";
    static final String ACTION_OK = "in.yugtools.yuglifepro.REMIND_OK";
    static final String ACTION_SNOOZE = "in.yugtools.yuglifepro.REMIND_SNOOZE";

    private ReminderScheduler() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Replace the whole plan. Alarms that are no longer in it are cancelled first. */
    static int apply(Context c, String planJson) {
        JSONArray plan;
        try {
            plan = new JSONArray(planJson == null ? "[]" : planJson);
        } catch (Exception e) {
            return 0;
        }
        cancelAll(c);
        prefs(c).edit().putString(PLAN, plan.toString()).apply();
        return arm(c, plan, System.currentTimeMillis());
    }

    /** Arm every entry in the plan that is still in the future. */
    static int arm(Context c, JSONArray plan, long from) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;
        int armed = 0;
        for (int i = 0; i < plan.length(); i++) {
            JSONObject o = plan.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at", 0);
            if (at <= from) continue;
            PendingIntent pi = fireIntent(c, o, at);
            try {
                if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                }
                armed++;
            } catch (SecurityException e) {
                try {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                    armed++;
                } catch (Exception ignored) {}
            }
        }
        return armed;
    }

    /** Put the stored plan back on its feet, for example after the phone restarts. */
    static int rearm(Context c) {
        try {
            JSONArray plan = new JSONArray(prefs(c).getString(PLAN, "[]"));
            return arm(c, plan, System.currentTimeMillis());
        } catch (Exception e) {
            return 0;
        }
    }

    private static PendingIntent fireIntent(Context c, JSONObject o, long at) {
        Intent i = new Intent(c, ReminderReceiver.class);
        i.setAction(ACTION_FIRE);
        i.putExtra("key", o.optString("key", ""));
        i.putExtra("item", o.optString("item", ""));
        i.putExtra("title", o.optString("title", ""));
        i.putExtra("body", o.optString("body", ""));
        i.putExtra("ok", o.optString("ok", "OK"));
        i.putExtra("snooze", o.optString("snooze", ""));
        i.putExtra("at", at);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(c, requestCode(o.optString("key", "") + at), i, flags);
    }

    static void cancelAll(Context c) {
        try {
            JSONArray plan = new JSONArray(prefs(c).getString(PLAN, "[]"));
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            for (int i = 0; i < plan.length(); i++) {
                JSONObject o = plan.optJSONObject(i);
                if (o == null) continue;
                long at = o.optLong("at", 0);
                PendingIntent pi = fireIntent(c, o, at);
                am.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {}
    }

    /** OK on one item: drop every remaining nudge for it, and leave the others alone. */
    static void cancelItem(Context c, String item) {
        try {
            JSONArray plan = new JSONArray(prefs(c).getString(PLAN, "[]"));
            JSONArray keep = new JSONArray();
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            for (int i = 0; i < plan.length(); i++) {
                JSONObject o = plan.optJSONObject(i);
                if (o == null) continue;
                if (item != null && item.equals(o.optString("item", ""))) {
                    long at = o.optLong("at", 0);
                    if (am != null) {
                        PendingIntent pi = fireIntent(c, o, at);
                        am.cancel(pi);
                        pi.cancel();
                    }
                } else {
                    keep.put(o);
                }
            }
            prefs(c).edit().putString(PLAN, keep.toString()).apply();
        } catch (Exception ignored) {}
    }

    /** "Remind me again in 5 minutes": one more nudge, and only that. */
    static void snooze(Context c, Intent from) {
        long at = System.currentTimeMillis() + 5 * 60 * 1000L;
        JSONObject o = new JSONObject();
        try {
            o.put("key", from.getStringExtra("key") + ":snooze" + at);
            o.put("item", from.getStringExtra("item"));
            o.put("title", from.getStringExtra("title"));
            o.put("body", from.getStringExtra("body"));
            o.put("ok", from.getStringExtra("ok"));
            o.put("snooze", from.getStringExtra("snooze"));
            o.put("at", at);
        } catch (Exception e) {
            return;
        }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = fireIntent(c, o, at);
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (Exception ignored) {}
    }

    static int requestCode(String key) {
        return Math.abs(String.valueOf(key).hashCode()) % 1000000;
    }
}
