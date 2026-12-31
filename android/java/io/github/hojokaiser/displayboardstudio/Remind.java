package io.github.hojokaiser.displayboardstudio;

import android.app.*;
import android.content.*;
import android.os.*;
import java.io.*;

/** Says that it is time to share a post, also while the app is closed. The page keeps the file "remind": time, id and name per line, separated by tabs. */
public final class Remind extends BroadcastReceiver {
    private static final String CHANNEL = "reminders";
    private static SharedPreferences memory(Context c) { return c.getSharedPreferences("remind", Context.MODE_PRIVATE); }
    /** Tells what is due and sets the alarm for the next one. */
    static void sync(Context c) {
        long now = System.currentTimeMillis(), last = memory(c).getLong("last", 0), next = Long.MAX_VALUE; if (last == 0 || last > now) last = now;
        for (String l : Core.readText(new File(WatchService.dir(c), "remind")).split("\n")) {
            String[] p = l.split("\t", 3); if (p.length < 3) continue; long t; try { t = Long.parseLong(p[0]); } catch (NumberFormatException e) { continue; }
            if (t > now) next = Math.min(next, t); else if (t > last && now - t < 172800000L) tell(c, p[1], p[2]);
        }
        memory(c).edit().putLong("last", now).apply();
        AlarmManager a = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); PendingIntent i = PendingIntent.getBroadcast(c, 0, new Intent(c, Remind.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (next == Long.MAX_VALUE) a.cancel(i); else if (Build.VERSION.SDK_INT < 31) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, i); else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, i); // to the minute needs a permission since Android 12
    }
    @SuppressWarnings("deprecation") private static void tell(Context c, String id, String name) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel h = new NotificationChannel(CHANNEL, "Time to share a post", NotificationManager.IMPORTANCE_DEFAULT); h.enableVibration(true); m.deleteNotificationChannel("campaigns"); m.createNotificationChannel(h);
            b = new Notification.Builder(c, CHANNEL);
        } else b = new Notification.Builder(c).setDefaults(Notification.DEFAULT_ALL);
        m.notify(id, 3, b.setSmallIcon(R.drawable.bell).setColor(0xffffc21a).setContentTitle("Time to share \u201c" + name + "\u201d").setContentText("Tap to share it.").setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build());
    }
    @Override public void onReceive(Context c, Intent i) { sync(c); }
}
