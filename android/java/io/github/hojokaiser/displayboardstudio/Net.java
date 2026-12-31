package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.net.*;
import java.util.Locale;
import java.util.concurrent.*;
import javax.net.ssl.SSLException;

/** Reading links and checking servers, as src/net.rs does. Errors are short words that the page turns into sentences. */
final class Net {
    private static final int MAX = 5 << 20;
    static final class Why extends Exception { Why(String w) { super(w); } }
    static final class Answer { int status; byte[] body = new byte[0]; }

    private static String why(IOException e) {
        return e instanceof UnknownHostException ? "dns" : e instanceof SocketTimeoutException ? "timeout" : e instanceof SSLException ? "cert" : "connect";
    }
    private interface Taker { void take(HttpURLConnection c, int status) throws IOException, Why; }
    /** The board at a link: its tag ("sum ..." if the other side gives none) and the board; null if it is still the one with the tag seen. */
    static String[] board(Core core, String link, String seen) throws Why {
        String[][] r = new String[1][];
        open(link, seen, null, null, (c, status) -> {
            if (status == 304) return;
            if (status == 401 || status == 403) throw new Why("private");
            if (status == 404 || status == 410) throw new Why("gone");
            if (status != 200) throw new Why("http");
            String tag = c.getHeaderField("ETag") != null ? "etag " + c.getHeaderField("ETag") : c.getHeaderField("Last-Modified") != null ? "date " + c.getHeaderField("Last-Modified") : "";
            if (!tag.isEmpty() && tag.equals(seen)) return;
            java.util.zip.CheckedInputStream in = new java.util.zip.CheckedInputStream(new BufferedInputStream(c.getInputStream(), 65536), new java.util.zip.CRC32());
            String show; try { show = Pack.read(core, in); } catch (SocketTimeoutException e) { throw e; } catch (IOException e) { throw new Why("bad"); }
            r[0] = new String[] { tag.isEmpty() ? "sum " + in.getChecksum().getValue() : tag, show };
        });
        return r[0];
    }
    /** Gets a link, following redirects. With headOnly the content is left out. */
    static Answer get(String link, boolean headOnly) throws Why { return get(link, headOnly, MAX, 20); }
    static Answer get(String link, boolean headOnly, int most, long secs) throws Why { return get(link, headOnly, most, secs, null, null); }
    /** With a key or a form it stays at this address: neither may follow a redirect to someone else. */
    static Answer get(String link, boolean headOnly, int most, long secs, String key, String form) throws Why {
        Answer a = new Answer();
        open(link, "", key, form, (c, status) -> {
            a.status = status; long start = System.nanoTime();
            InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
            if (headOnly || in == null) return;
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; o.write(b, 0, n)) { if (o.size() + n > most) throw new Why("big"); if (System.nanoTime() - start > secs * 1_000_000_000L) throw new Why("timeout"); }
            a.body = o.toByteArray();
        });
        return a;
    }
    private static void open(String link, String seen, String key, String form, Taker t) throws Why {
        String url = link.trim();
        for (int i = 0; i < 7; i++) {
            URL u;
            try {
                u = new URL(ascii(url)); String p = u.getProtocol();
                if (!(p.equals("http") || p.equals("https")) || u.getHost().isEmpty() || u.getUserInfo() != null || url.matches(".*[\\s\\p{Cntrl}].*")) throw new Why("bad");
            } catch (MalformedURLException e) { throw new Why("bad"); }
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) u.openConnection();
                c.setInstanceFollowRedirects(false); c.setConnectTimeout(8000); c.setReadTimeout(12000); c.setUseCaches(false);
                c.setRequestProperty("User-Agent", "DisplayBoardStudio"); c.setRequestProperty("Accept", "*/*"); c.setRequestProperty("Accept-Encoding", "identity");
                if (seen.startsWith("etag ")) c.setRequestProperty("If-None-Match", seen.substring(5)); else if (seen.startsWith("date ")) c.setRequestProperty("If-Modified-Since", seen.substring(5));
                if (key != null) c.setRequestProperty(key.substring(0, key.indexOf(':')), key.substring(key.indexOf(':') + 1).trim());
                if (form != null) { c.setDoOutput(true); try (OutputStream o = c.getOutputStream()) { o.write(Core.utf8(form)); } }
                int status = c.getResponseCode(); if (status < 100) throw new Why("http");
                String to = c.getHeaderField("Location");
                if (status >= 300 && status < 400 && to != null && key == null && form == null) { url = new URL(u, to).toString(); continue; }
                t.take(c, status); return;
            } catch (IOException e) { throw new Why(why(e)); } catch (RuntimeException e) { throw new Why("bad"); } finally { if (c != null) c.disconnect(); }
        }
        throw new Why("http");
    }
    /** Letters outside ASCII are sent as %XX. */
    private static String ascii(String s) {
        StringBuilder o = new StringBuilder(); for (byte b : Core.utf8(s)) if (b < 0) o.append(String.format(Locale.ROOT, "%%%02X", b & 255)); else o.append((char) b);
        return o.toString();
    }
    private static boolean number(String s) { return s.matches("[0-9]{1,5}") && Integer.parseInt(s) < 65536; }

    /** {"state": "up" | "warn" | "down", "ms", "code", "err"}. A web address must give a page; for a plain name or number it is enough that the machine answers. */
    static String check(String address) {
        long start = System.nanoTime(); String state = "up", err = ""; int code = 0;
        boolean page = address.startsWith("http://") || address.startsWith("https://"); int colon = address.indexOf(':');
        boolean port = !page && colon > 0 && number(address.substring(address.lastIndexOf(':') + 1)), v6 = colon != address.lastIndexOf(':');
        boolean site = !page && !port && !v6 && address.contains(".") && !address.matches("[0-9.]+");
        if (page || site) {
            try {
                Answer a;
                try { a = get(page ? address : "https://" + address, true); } catch (Why e) { if (!site || !(e.getMessage().equals("connect") || e.getMessage().equals("timeout"))) throw e; a = get("http://" + address, true); }
                code = a.status; state = code >= 500 ? "down" : code >= 400 ? "warn" : "up";
            } catch (Why e) { err = e.getMessage(); state = err.equals("cert") ? "warn" : "down"; }
        } else if (port && (!v6 || address.contains("]"))) {
            int c = address.lastIndexOf(':'); String w = connect(address.substring(0, c), Integer.parseInt(address.substring(c + 1)), 5000);
            if (w != null) { state = "down"; err = w.equals("refused") ? "connect" : w; }
        } else {
            int[] ports = { 443, 80, 22, 445, 3389, 53 }; ExecutorService pool = Executors.newFixedThreadPool(ports.length); CompletionService<String> all = new ExecutorCompletionService<>(pool);
            for (int p : ports) all.submit(() -> connect(address, p, 4000));
            state = "down"; err = "timeout";
            try { for (int i = 0; i < ports.length; i++) { String w = all.take().get(); if (w == null || w.equals("refused")) { state = "up"; err = ""; break; } } } catch (InterruptedException | ExecutionException e) { /* counts as down */ }
            pool.shutdownNow();
        }
        return "{\"state\":\"" + state + "\",\"ms\":" + (System.nanoTime() - start) / 1000000 + ",\"code\":" + code + ",\"err\":\"" + err + "\"}";
    }
    /** null: connected. */
    private static String connect(String host, int port, int limit) {
        try (Socket s = new Socket()) { s.connect(new InetSocketAddress(InetAddress.getByName(host), port), limit); return null; }
        catch (ConnectException e) { String m = String.valueOf(e.getMessage()).toLowerCase(Locale.ROOT); return m.contains("refused") ? "refused" : m.contains("timed") ? "timeout" : "connect"; }
        catch (IOException e) { return why(e); } catch (RuntimeException e) { return "bad"; }
    }

    /** How busy this device is, in percent; -1 where that can't be told (Android keeps the processor's load to itself). */
    static String stats(File dir) {
        long total = dir.getTotalSpace(), free = dir.getUsableSpace(), mem = 0, avail = -1;
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/meminfo"))) {
            for (String l; (l = r.readLine()) != null; ) { if (l.startsWith("MemTotal:")) mem = Long.parseLong(l.replaceAll("[^0-9]", "")); if (l.startsWith("MemAvailable:")) avail = Long.parseLong(l.replaceAll("[^0-9]", "")); }
        } catch (IOException | NumberFormatException e) { mem = 0; }
        return "{\"cpu\":-1,\"mem\":" + (mem > 0 && avail >= 0 ? Math.round((mem - avail) * 100.0 / mem) : -1) + ",\"disk\":" + (total > 0 ? Math.round((total - free) * 100.0 / total) : -1) + "}";
    }
}
