package in.yugtools.yuglifepro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Turns a scheduled reminder or task into a notification with two buttons, and carries out
 * what those buttons mean: OK ends the item for good, the second one adds a single nudge five
 * minutes later.
 */
public class ReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (action == null) return;

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || "android.intent.action.MY_PACKAGE_REPLACED".equals(action)) {
            ReminderScheduler.rearm(context);
            return;
        }

        String key = intent.getStringExtra("key");
        String item = intent.getStringExtra("item");
        int id = ReminderScheduler.requestCode(key);

        if (ReminderScheduler.ACTION_OK.equals(action)) {
            ReminderScheduler.cancelItem(context, item);
            cancel(context, id);
            return;
        }
        if (ReminderScheduler.ACTION_SNOOZE.equals(action)) {
            ReminderScheduler.snooze(context, intent);
            cancel(context, id);
            return;
        }
        if (!ReminderScheduler.ACTION_FIRE.equals(action)) return;

        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String ok = intent.getStringExtra("ok");
        String snooze = intent.getStringExtra("snooze");
        if (title == null || title.trim().isEmpty()) title = "YugLife OS";
        if (body == null) body = "";
        if (ok == null || ok.trim().isEmpty()) ok = "OK";

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String channelId = "yuglife";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (nm.getNotificationChannel(channelId) == null) {
                NotificationChannel ch = new NotificationChannel(channelId, "Reminders and air alerts",
                        NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("Reminders and tasks you set, and the air quality warning.");
                nm.createNotificationChannel(ch);
            }
        }
        if (Build.VERSION.SDK_INT >= 33
                && context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            return;
        }

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, id, open, flags);

        Intent okIntent = actionIntent(context, ReminderScheduler.ACTION_OK, intent, id + 1);
        Intent snoozeIntent = actionIntent(context, ReminderScheduler.ACTION_SNOOZE, intent, id + 2);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, channelId)
                : new Notification.Builder(context);
        b.setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setAutoCancel(false)
                .setOngoing(false)
                .setContentIntent(tap)
                .addAction(new Notification.Action.Builder(null, ok,
                        PendingIntent.getBroadcast(context, id + 1, okIntent, flags)).build());
        if (snooze != null && !snooze.trim().isEmpty()) {
            b.addAction(new Notification.Action.Builder(null, snooze,
                    PendingIntent.getBroadcast(context, id + 2, snoozeIntent, flags)).build());
        }
        try {
            nm.notify(id, b.build());
        } catch (Exception ignored) {}
    }

    private Intent actionIntent(Context context, String action, Intent from, int code) {
        Intent i = new Intent(context, ReminderReceiver.class);
        i.setAction(action);
        i.putExtra("key", from.getStringExtra("key"));
        i.putExtra("item", from.getStringExtra("item"));
        i.putExtra("title", from.getStringExtra("title"));
        i.putExtra("body", from.getStringExtra("body"));
        i.putExtra("ok", from.getStringExtra("ok"));
        i.putExtra("snooze", from.getStringExtra("snooze"));
        return i;
    }

    private void cancel(Context context, int id) {
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(id);
        } catch (Exception ignored) {}
    }
}
