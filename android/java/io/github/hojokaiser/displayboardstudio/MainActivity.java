package io.github.hojokaiser.displayboardstudio;

import android.app.Activity;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.app.UiModeManager;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import java.io.*;

/** Shows the page in a WebView and gives it the few things only Android can do. Everything else is in Core. */
public final class MainActivity extends Activity {
    private static final int PICK = 1, EXPORT = 2, NOTIFY = 3;
    private static Core core; // stays while the app's process lives, so a new window finds it again
    private static String url;
    private static WifiManager.MulticastLock lock;
    private WebView web;
    private ValueCallback<Uri[]> picked;
    private int exportId, watchId;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(0xff14181f); getWindow().setNavigationBarColor(0xff14181f);
        open();
        Core.thread(() -> {
            try {
                synchronized (MainActivity.class) {
                    if (core == null) {
                        Context app = getApplicationContext(); File dir = WatchService.dir(app); dir.mkdirs();
                        Core c = new Core(dir, name -> app.getAssets().open(name));
                        // A television is a screen unless someone says otherwise.
                        if (c.mode().isEmpty() && ((UiModeManager) getSystemService(UI_MODE_SERVICE)).getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION) c.setMode("screen");
                        url = c.start(); core = c;
                        // Without this many devices ignore the call that looks for screens.
                        WifiManager w = (WifiManager) app.getSystemService(WIFI_SERVICE);
                        if (w != null) { lock = w.createMulticastLock("screens"); lock.setReferenceCounted(false); lock.acquire(); }
                    }
                }
                runOnUiThread(() -> { if (web != null) web.loadUrl(url); WatchService.sync(this); });
            } catch (IOException e) { runOnUiThread(() -> { android.widget.Toast.makeText(this, "Display Board Studio could not start: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show(); finish(); }); }
        });
    }
    private void open() {
        web = new WebView(this); web.setBackgroundColor(0xff14181f);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { // only the app's own page; what somebody taps opens in the browser
                if (url != null && r.getUrl().toString().startsWith(url)) return false;
                if (r.hasGesture() && "https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (ActivityNotFoundException e) { /* no browser, as on some TVs */ }
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // out of memory, for example: a screen must go on by itself
                ((ViewGroup) v.getParent()).removeView(v); v.destroy(); show(false); open(); if (url != null) web.loadUrl(url); return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picked != null) picked.onReceiveValue(null);
                picked = done;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                for (String a : p.getAcceptTypes()) if (a.contains("audio/")) i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "audio/*", "application/ogg" }); else if (a.contains("image/")) i.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "image/*", "video/*" });
                try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picked = null; done.onReceiveValue(null); noFiles(); }
                return true;
            }
        });
        setContentView(web); web.requestFocus();
    }
    private void noFiles0() { android.widget.Toast.makeText(this, "Look in the phone's settings, under Notifications.", android.widget.Toast.LENGTH_LONG).show(); }
    private void noFiles() { android.widget.Toast.makeText(this, "This device has no app to choose files. Send boards to it over Wi-Fi instead.", android.widget.Toast.LENGTH_LONG).show(); }

    private final class Bridge {
        @JavascriptInterface public void playing(boolean on) { runOnUiThread(() -> show(on)); }
        /** The list to watch has changed. With ask, first gets the permissions that notifications need. Answers "ok" or "none". */
        @JavascriptInterface public void watch(int id, boolean ask) {
            runOnUiThread(() -> {
                if (!ask) { WatchService.sync(MainActivity.this); done(id, "ok"); return; }
                watchId = id;
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, NOTIFY);
                else watching();
            });
        }
        /** Opens the phone's page for the sound of the notifications. */
        @JavascriptInterface public void sounds() { runOnUiThread(() -> { try { startActivity(WatchService.sounds(MainActivity.this)); } catch (ActivityNotFoundException e) { noFiles0(); } }); }
        /** Offers the videos that the page made to other apps. */
        @JavascriptInterface public void shareVideos(int id) {
            runOnUiThread(() -> {
                File[] all = core.shared().listFiles(); java.util.ArrayList<Uri> u = new java.util.ArrayList<>();
                if (all != null) { java.util.Arrays.sort(all, (a, b) -> Long.compare(ShareFiles.number(a), ShareFiles.number(b))); for (File f : all) u.add(ShareFiles.link(MainActivity.this, f)); }
                if (u.isEmpty()) { done(id, "none"); return; }
                Intent i = u.size() == 1 ? new Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, u.get(0)) : new Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, u);
                ClipData c = ClipData.newRawUri("", u.get(0)); for (int k = 1; k < u.size(); k++) c.addItem(new ClipData.Item(u.get(k)));
                i.setType("video/mp4").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setClipData(c);
                try { startActivity(Intent.createChooser(i, null)); done(id, "ok"); } catch (ActivityNotFoundException e) { done(id, "none"); }
            });
        }
        /** Offers the last "count" things the page made, and a message, to other apps. The message is copied too: some apps leave it out. */
        @JavascriptInterface public void shareFiles(int id, int count, String text) {
            runOnUiThread(() -> {
                File[] all = count > 0 ? core.shared().listFiles() : null; java.util.ArrayList<Uri> u = new java.util.ArrayList<>(); String type = "text/plain";
                if (all != null) { java.util.Arrays.sort(all, (a, b) -> Long.compare(ShareFiles.number(a), ShareFiles.number(b))); for (File f : all) { u.add(ShareFiles.link(MainActivity.this, f)); type = ShareFiles.type(f.getName()); } }
                if (count > 0 && u.isEmpty()) { done(id, "none"); return; }
                Intent i = new Intent(u.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND).setType(type);
                if (u.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, u); else if (u.size() == 1) i.putExtra(Intent.EXTRA_STREAM, u.get(0));
                if (!u.isEmpty()) { ClipData c = ClipData.newRawUri("", u.get(0)); for (int k = 1; k < u.size(); k++) c.addItem(new ClipData.Item(u.get(k))); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setClipData(c); }
                if (!text.isEmpty()) { i.putExtra(Intent.EXTRA_TEXT, text); ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("", text)); }
                try { startActivity(Intent.createChooser(i, null)); done(id, "ok"); } catch (ActivityNotFoundException e) { done(id, "none"); }
            });
        }
        /** The times to remind have changed. With ask, first gets the permission that notifications need. Answers "ok" or "none". */
        @JavascriptInterface public void remind(int id, boolean ask) {
            runOnUiThread(() -> {
                Remind.sync(MainActivity.this); if (!ask) { done(id, "ok"); return; }
                remindId = id;
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, REMIND);
                else reminding();
            });
        }
        /** Saves the board that the page prepared as a file, where the person chooses. */
        @JavascriptInterface public void exportFile(int id, String name) {
            runOnUiThread(() -> {
                if (exportId != 0) done(exportId, "none");
                exportId = id;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name), EXPORT); }
                catch (ActivityNotFoundException e) { exportId = 0; done(id, "none"); noFiles(); }
            });
        }
    }
    @SuppressLint("BatteryLife") private void watching() {
        int id = watchId; watchId = 0; if (id == 0) return;
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (!m.areNotificationsEnabled()) { done(id, "none"); return; }
        WatchService.sync(this); done(id, "ok");
        // Without this Android cuts the network while the phone lies still, and news would come late.
        if (!((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()))
            try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { /* news may come late */ }
    }
    @Override public void onRequestPermissionsResult(int request, String[] what, int[] given) { if (request == NOTIFY) watching(); else if (request == REMIND) reminding(); }
    private int remindId; private static final int REMIND = 41;
    private void reminding() { int id = remindId; remindId = 0; if (id != 0) done(id, ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled() ? "ok" : "none"); }
    private void done(int id, String value) { if (web != null) web.evaluateJavascript("nativeDone(" + id + "," + Core.json(value) + ")", null); }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK && picked != null) {
            Uri[] u = null;
            if (result == RESULT_OK && data != null) {
                ClipData c = data.getClipData();
                if (c != null) { u = new Uri[c.getItemCount()]; for (int i = 0; i < u.length; i++) u[i] = c.getItemAt(i).getUri(); } else if (data.getData() != null) u = new Uri[] { data.getData() };
            }
            picked.onReceiveValue(u); picked = null;
        } else if (request == EXPORT && exportId != 0) {
            int id = exportId; exportId = 0; Uri to = result == RESULT_OK && data != null ? data.getData() : null;
            if (to == null) { done(id, "none"); return; }
            Core.thread(() -> {
                String r = "ok";
                try (OutputStream o = getContentResolver().openOutputStream(to, "wt")) { core.export(new BufferedOutputStream(o, 65536)); } catch (IOException | RuntimeException e) { r = "error"; }
                String answer = r; runOnUiThread(() -> done(id, answer));
            });
        }
    }

    /** While a board plays: nothing but the board, and the display stays on. */
    @SuppressWarnings("deprecation") private void show(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (on && android.os.Build.VERSION.SDK_INT >= 28) { WindowManager.LayoutParams p = getWindow().getAttributes(); p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES; getWindow().setAttributes(p); }
        getWindow().getDecorView().setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION : 0);
    }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.androidBack && androidBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
    @Override protected void onPause() { super.onPause(); web.onPause(); if (lock != null && core != null && !"screen".equals(core.mode())) lock.release(); /* it costs battery */ }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (lock != null) lock.acquire(); }
    @Override protected void onDestroy() { super.onDestroy(); WebView w = web; web = null; w.destroy(); }
}
