package io.github.hojokaiser.displayboardstudio;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;
import java.io.File;

/** Keeps an eye on the screens while the app is closed, and tells the phone when one has trouble: a normal notification, with the sound the person chose for it and a number on the app's icon. */
public final class WatchService extends Service {
    private static final String STAY = "watching", NEWS = "trouble"; // a channel keeps its sound for good, so the silent one from before ("news") was replaced
    private static final int ID = 1;
    private Watch watch; private HandlerThread thread; private Handler work; private PowerManager.WakeLock awake; private String line = ""; private volatile boolean over;

    static File dir(Context c) { return new File(c.getFilesDir(), "DisplayBoardStudio"); }
    /** Starts or stops it, as the file "watch" says. */
    static void sync(Context c) {
        Intent i = new Intent(c, WatchService.class);
        if (!Watch.wanted(dir(c))) { c.stopService(i); return; }
        try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (RuntimeException e) { /* not allowed right now: it starts with the app */ }
    }
    /** After the phone was restarted. */
    public static final class Boot extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) { sync(c); Remind.sync(c); } } }

    @android.annotation.TargetApi(26) private static NotificationChannel news() { NotificationChannel c = new NotificationChannel(NEWS, "Something needs attention", NotificationManager.IMPORTANCE_HIGH); c.enableVibration(true); c.setShowBadge(true); return c; }
    /** The phone's own page where the person chooses the sound. */
    static Intent sounds(Context c) {
        if (Build.VERSION.SDK_INT < 26) return new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + c.getPackageName()));
        c.getSystemService(NotificationManager.class).createNotificationChannel(news());
        return new Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName()).putExtra(android.provider.Settings.EXTRA_CHANNEL_ID, NEWS);
    }
    private final java.util.Map<String, java.util.List<String>> shown = new java.util.HashMap<>();
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public void onCreate() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager m = getSystemService(NotificationManager.class);
            NotificationChannel a = new NotificationChannel(STAY, "Watching your screens", NotificationManager.IMPORTANCE_MIN), b = news();
            a.setShowBadge(false); m.deleteNotificationChannel("news");
            m.createNotificationChannel(a); m.createNotificationChannel(b);
        }
        watch = new Watch(dir(this)); line = "Starting…";
        awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DisplayBoardStudio:watch"); awake.setReferenceCounted(false);
        thread = new HandlerThread("watch"); thread.start(); work = new Handler(thread.getLooper());
    }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        try { if (Build.VERSION.SDK_INT >= 29) startForeground(ID, lasting(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); else startForeground(ID, lasting()); }
        catch (RuntimeException e) { stopSelf(); return START_NOT_STICKY; }
        work.removeCallbacksAndMessages(null); work.post(this::round);
        return START_STICKY;
    }
    private void round() {
        if (!Watch.wanted(dir(this))) { stopSelf(); return; }
        PowerManager p = (PowerManager) getSystemService(POWER_SERVICE);
        // A sleeping phone has no network unless the person allowed it: silence then says nothing about the screens.
        if (!p.isDeviceIdleMode() || p.isIgnoringBatteryOptimizations(getPackageName())) {
            awake.acquire(120000);
            try { String l = watch.round(this::tell); if (over) return; if (!l.equals(line)) { line = l; manager().notify(ID, lasting()); } } catch (RuntimeException e) { /* next time */ } finally { awake.release(); }
        }
        synchronized (this) { if (over) return;
        work.removeCallbacksAndMessages(null); work.postDelayed(this::round, 60000);
        // While the phone sleeps the line above stands still; the alarm wakes it now and then.
        ((AlarmManager) getSystemService(ALARM_SERVICE)).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 180000, alarm()); }
    }
    private PendingIntent alarm() {
        Intent i = new Intent(this, WatchService.class); int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return Build.VERSION.SDK_INT >= 26 ? PendingIntent.getForegroundService(this, 0, i, f) : PendingIntent.getService(this, 0, i, f);
    }
    private NotificationManager manager() { return (NotificationManager) getSystemService(NOTIFICATION_SERVICE); }
    @SuppressWarnings("deprecation") private Notification.Builder start(String channel) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, channel) : new Notification.Builder(this).setPriority(channel.equals(NEWS) ? Notification.PRIORITY_HIGH : Notification.PRIORITY_MIN);
        return b.setSmallIcon(R.drawable.bell).setColor(0xffffc21a).setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
    }
    private Notification lasting() { return start(STAY).setOngoing(true).setShowWhen(false).setContentTitle("Watching your screens").setContentText(line).build(); }
    @SuppressWarnings("deprecation") private void tell(String tag, String title, String text) {
        if (over) return;
        java.util.List<String> old = shown.remove(tag); if (text == null) { manager().cancel(tag, 2); return; }
        java.util.List<String> now = java.util.Arrays.asList(text.split("\n")); shown.put(tag, now);
        Notification.Builder b = start(NEWS).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setShowWhen(true).setWhen(System.currentTimeMillis())
            .setNumber(now.size()).setOnlyAlertOnce(old != null && old.containsAll(now)); // the number on the icon; no sound when one of several troubles is over
        if (Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_ALL);
        manager().notify(tag, 2, b.build());
    }
    @Override public synchronized void onDestroy() { over = true; ((AlarmManager) getSystemService(ALARM_SERVICE)).cancel(alarm()); work.removeCallbacksAndMessages(null); thread.quitSafely(); }
}
