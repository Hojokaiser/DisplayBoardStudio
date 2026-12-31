package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The same service the PC program gives its page (src/lib.rs), without anything from Android, so that it can be tested on a PC.
 * It listens on 127.0.0.1 only and needs a secret in its address.
 */
final class Core {
    interface Assets { InputStream open(String name) throws IOException; }

    final File dir, media;
    final String token = randomHex(40);
    final Screens screens;
    /** Goes up when a board arrives over the network. */
    final AtomicInteger shows = new AtomicInteger();
    /** Goes up when a notice arrives or is taken off. */
    final AtomicInteger notices = new AtomicInteger();
    private final Object bell = new Object();
    /** Counts one up and wakes the pages that wait for news. */
    void news(AtomicInteger n) { synchronized (bell) { n.incrementAndGet(); bell.notifyAll(); } }
    final Assets assets;
    private final Object write = new Object();
    private volatile String[] prepared = { "", "" };
    private boolean listening;
    int port;

    Core(File dir, Assets assets) {
        this.dir = dir; this.assets = assets;
        media = new File(dir, "media"); media.mkdirs();
        parts = new Parts(this); screens = new Screens(this);
    }

    // ---- Small helpers
    static String randomHex(int chars) {
        byte[] b = new byte[(chars + 1) / 2]; new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.substring(0, chars);
    }
    static byte[] utf8(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    static String json(String s) {
        StringBuilder o = new StringBuilder("\"");
        for (char c : s.toCharArray()) { if (c == '"' || c == '\\') o.append('\\').append(c); else if (c < 32) o.append(String.format(Locale.ROOT, "\\u%04x", (int) c)); else o.append(c); }
        return o.append('"').toString();
    }
    static String readText(File f) {
        try (InputStream in = new FileInputStream(f)) { return new String(readAll(in, Integer.MAX_VALUE), StandardCharsets.UTF_8); } catch (IOException e) { return ""; }
    }
    static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) { if (o.size() + n > max) throw new IOException("too long"); o.write(b, 0, n); }
        return o.toByteArray();
    }
    /** Copies up to size bytes; says how many there were. */
    static long copy(InputStream in, OutputStream out, long size) throws IOException {
        byte[] b = new byte[65536]; long left = size;
        while (left > 0) { int n = in.read(b, 0, (int) Math.min(left, b.length)); if (n < 0) break; if (out != null) out.write(b, 0, n); left -= n; }
        return size - left;
    }
    /** A power cut leaves either the old or the new file. */
    void writeSafely(String name, byte[] data) throws IOException { writeSafely(name, new ByteArrayInputStream(data), data.length); }
    /** Straight from the network to the disk: a phone version can be larger than the memory an app gets. */
    void writeSafely(String name, InputStream in, long size) throws IOException {
        synchronized (write) {
            File tmp = new File(dir, name + ".new"); boolean all = false;
            try (FileOutputStream f = new FileOutputStream(tmp)) { all = copy(in, f, size) == size; f.getFD().sync(); } finally { if (!all) tmp.delete(); }
            if (!all) throw new EOFException();
            if (!tmp.renameTo(new File(dir, name))) throw new IOException("rename");
        }
    }

    /** "board", "screen", or "" until someone has chosen. */
    String mode() { return readText(new File(dir, "mode")); }
    void setMode(String m) throws IOException { writeSafely("mode", utf8(m)); listenIfScreen(); }
    private synchronized void listenIfScreen() { if (genuine() && !listening && mode().equals("screen")) { listening = true; screens.listen(); } }

    // ---- The server
    /** Starts it and gives the address of the page. */
    String start() throws IOException {
        final ServerSocket s = new ServerSocket(0, 50, InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }));
        port = s.getLocalPort();
        serve(s, 64, this::handle);
        listenIfScreen();
        return "http://127.0.0.1:" + port + "/" + token + "/";
    }
    interface Handler { void handle(Request r, OutputStream out) throws IOException; }
    static void serve(ServerSocket server, int most, Handler h) {
        AtomicInteger busy = new AtomicInteger();
        thread(() -> {
            while (true) {
                Socket s;
                try { s = server.accept(); } catch (IOException e) { pause(200); continue; }
                if (busy.incrementAndGet() > most) { busy.decrementAndGet(); close(s); continue; }
                thread(() -> {
                    try {
                        s.setSoTimeout(60000);
                        Request r = Request.read(s.getInputStream());
                        if (r != null) {
                            h.handle(r, s.getOutputStream());
                            // Reads what was left unread for a moment: closing at once could lose the answer.
                            s.shutdownOutput(); s.setSoTimeout(2000); copy(r.body, null, r.body.left > 0 ? 8 << 20 : 0);
                        }
                    } catch (IOException | RuntimeException | OutOfMemoryError e) { /* the other side left, or it was too big */ } finally { busy.decrementAndGet(); close(s); }
                });
            }
        });
    }
    static void thread(Runnable r) { Thread t = new Thread(r); t.setDaemon(true); t.start(); }
    static void pause(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }
    static void close(Closeable c) { try { c.close(); } catch (IOException e) { /* gone already */ } }

    /** Never gives more than the request said it would send. */
    static final class Body extends InputStream {
        final InputStream in; long left;
        Body(InputStream in, long left) { this.in = in; this.left = left; }
        @Override public int read() throws IOException { if (left <= 0) return -1; int c = in.read(); if (c >= 0) left--; return c; }
        @Override public int read(byte[] b, int o, int n) throws IOException { if (left <= 0) return -1; int k = in.read(b, o, (int) Math.min(n, left)); if (k > 0) left -= k; return k; }
    }
    static final class Request {
        String method, path; final Map<String, String> headers = new HashMap<>(); Body body;
        static Request read(InputStream raw) throws IOException {
            InputStream in = new BufferedInputStream(raw, 65536); int[] room = { 32 << 10 };
            String first = line(in, room); if (first == null) return null;
            String[] p = first.split(" "); if (p.length < 2) return null;
            Request r = new Request(); r.method = p[0]; r.path = p[1];
            for (String l; ; ) {
                l = line(in, room); if (l == null) return null; if (l.isEmpty()) break;
                int c = l.indexOf(':'); if (c < 0) return null; r.headers.put(l.substring(0, c).toLowerCase(Locale.ROOT), l.substring(c + 1).trim());
            }
            long n = 0; try { n = Math.max(0, Long.parseLong(r.header("content-length"))); } catch (NumberFormatException e) { /* none */ }
            r.body = new Body(in, n); return r;
        }
        private static String line(InputStream in, int[] room) throws IOException {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            for (int c; (c = in.read()) != '\n'; o.write(c)) if (c < 0 || --room[0] < 0) return null;
            String s = new String(o.toByteArray(), StandardCharsets.UTF_8); return s.endsWith("\r") ? s.substring(0, s.length() - 1) : s;
        }
        String header(String k) { String v = headers.get(k); return v == null ? "" : v; }
        String text(int max) throws IOException {
            long n = body.left; if (n > max) throw new IOException("too long");
            byte[] b = readAll(body, max); if (b.length != n) throw new EOFException(); return new String(b, StandardCharsets.UTF_8);
        }
    }
    static void reply(OutputStream out, String status, String kind, String extra, byte[] body) throws IOException { head(out, status, kind, extra, body.length); out.write(body); out.flush(); }
    private static void head(OutputStream out, String status, String kind, String extra, long size) throws IOException {
        out.write(utf8("HTTP/1.1 " + status + "\r\nContent-Type: " + kind + "\r\nContent-Length: " + size + "\r\nConnection: close\r\nCache-Control: no-store\r\n"
            + "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n" + extra + "\r\n"));
    }
    static void text(OutputStream out, String s) throws IOException { reply(out, "200 OK", "text/plain; charset=utf-8", "", utf8(s)); }
    private static void json(OutputStream out, String s) throws IOException { reply(out, "200 OK", "application/json", "", utf8(s)); }
    static void none(OutputStream out, String status) throws IOException { reply(out, status, "text/plain", "", new byte[0]); }

    private static final String CSP = "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'\r\n";

    /** The phone version while someone looks at it here: its own scripts, but no way to this server. */
    private static final String WEB_CSP = "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; frame-ancestors 'self'; sandbox allow-scripts\r\n";

    private void handle(Request r, OutputStream out) throws IOException {
        String me = "127.0.0.1:" + port, start = "/" + token + "/";
        if (!r.header("host").equals(me) || !r.path.startsWith(start)) { none(out, "403 Forbidden"); return; }
        if (r.method.equals("POST") && r.headers.containsKey("origin") && !r.header("origin").equals("http://" + me)) { none(out, "403 Forbidden"); return; }
        String path = r.path.substring(start.length()), query = "";
        int q = path.indexOf('?'); if (q >= 0) { query = path.substring(q + 1); path = path.substring(0, q); }
        if (!genuine()) { reply(out, "200 OK", "text/html; charset=utf-8", CSP, utf8(CHANGED)); return; }
        try { route(r, path, query, out); } catch (Failed e) { reply(out, "502 Bad Gateway", "text/plain; charset=utf-8", "", utf8(e.getMessage())); }
    }
    /** The credit file, credit.js: its first line is a seal (RSA-4096 with SHA-512) over all the rest, that only the maker's private key can make. As in src/seal.rs. */
    private Boolean genuine;
    synchronized boolean genuine() {
        if (genuine == null) try (InputStream f = assets.open("credit.js"); InputStream k = assets.open("credit.key")) {
            byte[] b = readAll(f, 1 << 20), n = Parts.hex(new String(readAll(k, 4096), StandardCharsets.UTF_8).trim());
            boolean yes = false;
            if (b.length > 1028 && n.length == 512 && new String(b, 0, 3, StandardCharsets.ISO_8859_1).equals("// ") && b[1027] == '\n') {
                java.security.Signature v = java.security.Signature.getInstance("SHA512withRSA");
                v.initVerify(java.security.KeyFactory.getInstance("RSA").generatePublic(new java.security.spec.RSAPublicKeySpec(new java.math.BigInteger(1, n), java.math.BigInteger.valueOf(65537))));
                v.update(b, 1028, b.length - 1028); yes = v.verify(Parts.hex(new String(b, 3, 1024, StandardCharsets.ISO_8859_1)));
            }
            genuine = yes;
        } catch (IOException | java.security.GeneralSecurityException | RuntimeException e) { genuine = false; }
        return genuine;
    }
    private static final String CHANGED = "<!DOCTYPE html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Changed copy</title><body style=\"font:18px/1.6 sans-serif;max-width:34em;margin:15vh auto;padding:0 1.5em;color:#1b212b\"><h1 style=\"font-size:1.5em\">This copy was changed</h1><p>The file that says who made this app is damaged or was changed, so the app does not start. Your boards are safe.</p><p>The real app is free, for everyone:<br><b>hojokaiser.github.io/DisplayBoardStudio</b></p></body></html>";
    static final class Failed extends IOException { Failed(String why) { super(why == null ? "failed" : why); } }

    private void route(Request r, String path, String query, OutputStream out) throws IOException {
        String file = query.equals("screen") ? "screen.json" : query.equals("notices") ? "notices" : "shows.json";
        if (r.method.equals("GET")) {
            if (path.equals("api/load")) {
                File f = new File(dir, file); if (!f.exists()) { text(out, ""); return; }
                byte[] b; try (InputStream in = new FileInputStream(f)) { b = readAll(in, Integer.MAX_VALUE); } catch (IOException e) { throw new Failed(e.getMessage()); }
                reply(out, "200 OK", "application/json", "", b);
            } else if (path.startsWith("media/")) sendMedia(path.substring(6), r.header("range"), out);
            else if (path.equals("api/stats")) json(out, Net.stats(dir));
            else if (path.equals("api/info")) json(out, screens.info());
            else if (path.equals("api/parts")) text(out, parts.list());
            else if (path.equals("api/trial")) text(out, parts.onTrial() ? "1" : "");
            else if (path.equals("api/web")) { File f = new File(dir, "phone.html"); if (!f.isFile()) throw new Failed("none"); try (InputStream in = new FileInputStream(f)) { long n = f.length(); head(out, "200 OK", "text/html; charset=utf-8", WEB_CSP, n); copy(in, out, n); out.flush(); } }
            else if (path.equals("api/events")) events(out);
            else asset(path, out);
            return;
        }
        if (!r.method.equals("POST")) { none(out, "405 Method Not Allowed"); return; }
        switch (path) {
            case "api/save": { String t = r.text(50 << 20); try { writeSafely(file, utf8(t)); } catch (IOException e) { throw new Failed(e.getMessage()); } text(out, ""); break; }
            case "api/media": try { text(out, Pack.store(this, query, r.body)); } catch (IOException e) { throw new Failed(e.getMessage()); } break;
            case "api/clean": Pack.clean(this, new HashSet<>(Arrays.asList(r.text(4 << 20).split("\n")))); text(out, ""); break;
            case "api/fetch": { Net.Answer a; try { a = Net.get(r.text(8192), false); } catch (Net.Why e) { throw new Failed(e.getMessage()); } reply(out, "200 OK", "text/plain; charset=utf-8", "X-Status: " + a.status + "\r\n", a.body); break; }
            case "api/till": { Net.Answer a; try { a = Till.ask(this, r.text(64 << 10)); } catch (Net.Why e) { throw new Failed(e.getMessage()); } reply(out, "200 OK", "text/plain; charset=utf-8", "X-Status: " + a.status + "\r\n", a.body); break; }
            case "api/grab": { Net.Answer a; try { a = Net.get(r.text(8192), false, 30 << 20, 90); } catch (Net.Why e) { throw new Failed(e.getMessage()); } reply(out, "200 OK", "application/octet-stream", "X-Status: " + a.status + "\r\n", a.body); break; }
            case "api/video": try { keepVideo(query, r.body); text(out, ""); } catch (IOException e) { throw new Failed(e.getMessage()); } break;
            case "api/works": parts.works(mode().equals("screen") ? "screen" : "board"); text(out, ""); break;
            case "api/part": if (r.body.left > Parts.MOST) throw new Failed("file"); try { text(out, parts.install(readAll(r.body, Parts.MOST))); } catch (Parts.Bad e) { throw new Failed(e.getMessage()); } break;
            case "api/partback": parts.undo(r.text(40)); text(out, ""); break;
            case "api/partsend": { String[] p = r.text(400).split("\n", 2); text(out, screens.sendParts(p[0], p.length > 1 ? p[1] : "")); break; }
            case "api/check": json(out, Net.check(r.text(8192).trim())); break;
            case "api/prepare": prepared = split(r.text(50 << 20)); web = false; video = null; text(out, ""); break;
            case "api/webfile": { if (r.body.left > 200 << 20) throw new Failed("too long"); try { writeSafely("phone.html", r.body, r.body.left); } catch (IOException e) { throw new Failed(e.getMessage()); } web = true; video = null; text(out, ""); break; }
            case "api/import": try { text(out, Pack.read(this, r.body)); } catch (IOException e) { throw new Failed(e.getMessage()); } break;
            case "api/screens": text(out, Screens.find(r.text(300).trim())); break;
            case "api/pair": { String[] p = r.text(300).split("\n", 2); text(out, Screens.pair(p[0], p.length > 1 ? p[1] : "")); break; }
            case "api/send": { String[] p = r.text(50 << 20).split("\n", 3); if (p.length < 3) throw new Failed("send"); String[] s = split(p[2]); text(out, screens.send(p[0], p[1], files(s[0]), s[1])); break; }
            case "api/status": case "api/notice": case "api/link": case "api/turn": { String[] p = r.text(6000).split("\n", 3); text(out, Screens.ask(path.substring(3), p[0], p.length > 1 ? p[1] : "", p.length > 2 ? p[2] : "")); break; }
            case "api/hang": if (!screens.turn(r.text(40))) throw new Failed("turn"); text(out, ""); break;
            case "api/report": screens.report(r.text(20000)); text(out, ""); break;
            case "api/remind": { String t = r.text(50000); try { writeSafely("remind", utf8(t)); } catch (IOException e) { throw new Failed(e.getMessage()); } text(out, ""); break; }
            case "api/watch": { String t = r.text(50000); try { writeSafely("watch", utf8(t)); } catch (IOException e) { throw new Failed(e.getMessage()); } text(out, ""); break; }
            case "api/mode": { String m = r.text(20); if (!m.equals("board") && !m.equals("screen")) throw new Failed("mode"); setMode(m); text(out, ""); break; }
            case "api/rename": screens.rename(r.text(400)); text(out, ""); break;
            default: none(out, "404 Not Found");
        }
    }
    /** "file\nfile\n\nshow"; without files it starts with the empty line. */
    private static String[] split(String t) {
        if (t.startsWith("\n") || t.startsWith("{")) return new String[] { "", t.trim() };
        int i = t.indexOf("\n\n"); return i < 0 ? new String[] { "", t } : new String[] { t.substring(0, i), t.substring(i + 2) };
    }
    static List<String> files(String list) { return list.isEmpty() ? Collections.<String>emptyList() : Arrays.asList(list.split("\n")); }
    final AtomicInteger renewed = new AtomicInteger(); final Parts parts;
    private volatile boolean web;
    private volatile File video;
    File shared() { return new File(dir, "share"); }
    /** Whether a file of this name may be shared: any letters and "06.00", but no folders. */
    static boolean shareable(String n) { return n != null && n.length() <= 200 && utf8(n).length <= 250 && n.matches("[^./\\\\\\p{Cntrl}][^/\\\\\\p{Cntrl}]*\\.(mp4|jpg|png)"); }
    /** Keeps a video made on the page, to be saved or shared. "1name" clears the ones before, "0name" adds to them. */
    private void keepVideo(String query, Body body) throws IOException {
        String name = java.net.URLDecoder.decode(query.replace("+", "%2B"), "UTF-8"); if (!name.matches("(?s)[01].*") || !shareable(name.substring(1))) throw new IOException("name");
        File d = shared(); d.mkdirs(); File[] old = d.listFiles(); if (name.charAt(0) == '1' && old != null) for (File f : old) f.delete();
        File f = new File(d, name.substring(1)); long size = body.left; boolean done = false;
        try (OutputStream o = new FileOutputStream(f)) { done = copy(body, o, size) == size; } finally { if (!done) f.delete(); }
        if (!done) throw new EOFException(); video = f;
    }
    /** Writes what was prepared last: the phone version, or the board as a .displayboard file. */
    void export(OutputStream out) throws IOException {
        File v = video; if (v != null) { try (InputStream in = new FileInputStream(v)) { copy(in, out, Long.MAX_VALUE); } out.flush(); return; }
        if (web) { try (InputStream in = new FileInputStream(new File(dir, "phone.html"))) { copy(in, out, Long.MAX_VALUE); } out.flush(); return; }
        String[] p = prepared; List<String> f = files(p[0]); long[] size = new long[1];
        Pack.write(this, Pack.head(this, f, p[1], size), f, out);
    }

    private void asset(String name, OutputStream out) throws IOException {
        String f = name.isEmpty() ? (mode().equals("screen") ? "viewer.html" : "designer.html") : name;
        String kind = f.endsWith(".html") ? "text/html; charset=utf-8" : f.endsWith(".js") ? "text/javascript; charset=utf-8" : f.equals("licenses.txt") ? "text/plain; charset=utf-8" : f.endsWith(".css") ? "text/css" : f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".woff2") ? "font/woff2" : null;
        if (kind == null || f.contains("/") || f.contains("..")) { none(out, "404 Not Found"); return; }
        if (name.isEmpty()) parts.starting(mode().equals("screen") ? "screen" : "board");
        byte[] b = parts.file(f); if (b == null) try (InputStream in = assets.open(f)) { b = readAll(in, 20 << 20); } catch (IOException e) { none(out, "404 Not Found"); return; }
        reply(out, "200 OK", kind, name.isEmpty() ? CSP : "", b);
    }
    private void sendMedia(String name, String range, OutputStream out) throws IOException {
        String kind = Pack.mediaType(name); File f = new File(media, name);
        if (kind == null || !f.isFile()) { none(out, "404 Not Found"); return; }
        long size = f.length(), from = 0, to = size; boolean part = false;
        if (range.startsWith("bytes=") && range.indexOf('-') > 0) {
            String a = range.substring(6, range.indexOf('-')).trim(), b = range.substring(range.indexOf('-') + 1).trim();
            try {
                if (a.isEmpty()) from = Math.max(0, size - Long.parseLong(b)); else { from = Long.parseLong(a); if (!b.isEmpty()) to = Math.min(size, Long.parseLong(b) + 1); }
                part = true;
            } catch (NumberFormatException e) { from = 0; }
            if (part && from >= to) { reply(out, "416 Range Not Satisfiable", "text/plain", "Content-Range: bytes */" + size + "\r\n", new byte[0]); return; }
        }
        out.write(utf8("HTTP/1.1 " + (part ? "206 Partial Content" : "200 OK") + "\r\nContent-Type: " + kind + "\r\nContent-Length: " + (to - from) + "\r\nAccept-Ranges: bytes\r\n"
            + "X-Content-Type-Options: nosniff\r\nCache-Control: private, max-age=86400\r\nConnection: close\r\n" + (part ? "Content-Range: bytes " + from + "-" + (to - 1) + "/" + size + "\r\n" : "") + "\r\n"));
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) { r.seek(from); copy(new FileInputStream(r.getFD()), out, to - from); }
        out.flush();
    }
    private void events(OutputStream out) throws IOException {
        out.write(utf8("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 1000\n\n")); out.flush();
        for (int seen = shows.get(), told = notices.get(), was = renewed.get(); ; ) {
            synchronized (bell) { if (shows.get() == seen && notices.get() == told && renewed.get() == was) try { bell.wait(2000); } catch (InterruptedException e) { return; } }
            if (renewed.get() != was) { out.write(utf8("event: part\ndata: 1\n\n")); out.flush(); return; }
            int now = shows.get(), n = notices.get(); if (n == told && now == seen) out.write(utf8(":\n\n"));
            if (n != told) { told = n; out.write(utf8("event: notice\ndata: 1\n\n")); }
            if (now != seen) { seen = now; out.write(utf8("event: show\ndata: 1\n\n")); }
            out.flush();
        }
    }
}
