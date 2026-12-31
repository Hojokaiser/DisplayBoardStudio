package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Both sides of sending a board over the local network; speaks the same language as src/screens.rs. */
final class Screens {
    static final int PORT = 47811;
    private static final String CALL = "VFLOWBOARD who is there";
    private final Core core;
    private final String id;
    private final List<String> keys = new ArrayList<>();
    private String name, code = newCode();
    private int wrong, port;
    private long reported; private String report, link = "";

    private static String newCode() { return String.format(Locale.ROOT, "%06d", Long.parseLong(Core.randomHex(15), 16) % 1000000); }

    Screens(Core core) {
        this.core = core;
        String[] l = Core.readText(new File(core.dir, "screen")).split("\n");
        if (l.length >= 2) { id = l[0]; name = l[1]; for (int i = 2; i < l.length; i++) if (!l[i].isEmpty()) keys.add(l[i]); }
        else { id = Core.randomHex(16); name = "Screen " + id.substring(0, 3).toUpperCase(Locale.ROOT); }
    }
    private void save() {
        StringBuilder s = new StringBuilder(id + "\n" + name); for (String k : keys) s.append('\n').append(k);
        try { core.writeSafely("screen", Core.utf8(s.toString())); } catch (IOException e) { /* asks for the code again next time */ }
    }
    synchronized void rename(String n) { n = n.replaceAll("\\p{Cntrl}", "").trim(); if (n.length() > 40) n = n.substring(0, 40); if (!n.isEmpty()) { name = n; save(); } }
    synchronized String info() {
        InetAddress a = port > 0 ? myAddress() : null;
        return "{\"name\":" + Core.json(name) + ",\"code\":" + Core.json(code) + ",\"address\":" + Core.json(a == null ? "" : a.getHostAddress() + (port == PORT ? "" : ":" + port)) + ",\"turn\":" + Core.json(Core.readText(new File(core.dir, "turn"))) + "}";
    }
    /** What the screen's page says about itself: "playing" or "open", the board, the card with (after tabs) size and turn, then one line per problem. */
    synchronized void report(String t) { report = t; reported = System.nanoTime(); }
    /** The seconds since the page last said something or -1, the internet link with how it went, and what the page said. */
    private synchronized String status() { return "VFLOWBOARD\n" + id + "\n" + name + "\n" + (report == null ? -1 : (System.nanoTime() - reported) / 1_000_000_000L) + "\n" + link + "\n" + (report == null ? "" : report); }
    private String turned(String t) { boolean done = turn(t); core.news(core.notices); return done ? "ok" : "failed"; } // the page looks at both
    private synchronized String link(String t) {
        if (!t.isEmpty() && !t.matches("https?://\\P{Cntrl}+")) return "failed";
        try { core.writeSafely("link", Core.utf8(t)); } catch (IOException e) { return "failed"; }
        link = t.isEmpty() ? "" : t + "\twait"; return "ok";
    }
    /**
     * Looks at the internet link once a minute and plays the board that is there when it changes. The file "link" has the
     * address and, once a board came from it, that board's tag. Without tags the whole file is read every 15 minutes.
     */
    private void follow() {
        File file = new File(core.dir, "link"); String last = "";
        for (long next = System.nanoTime(); ; Core.pause(2000)) {
            String text = Core.readText(file); int cut = text.indexOf('\n'); String url = cut < 0 ? text : text.substring(0, cut), seen = cut < 0 ? "" : text.substring(cut + 1);
            if (!url.equals(last)) { last = url; next = System.nanoTime(); }
            if (url.isEmpty() || System.nanoTime() - next < 0) continue;
            String how = "ok"; long wait = 60;
            try {
                String[] got = Net.board(core, url, seen);
                if (got != null) {
                    if (got[0].startsWith("sum ")) wait = 900;
                    if (!got[0].equals(seen)) synchronized (this) {
                        if (Core.readText(file).equals(text)) { core.writeSafely("screen.json", Core.utf8(got[1])); core.writeSafely("link", Core.utf8(url + "\n" + got[0])); core.news(core.shows); } else how = "wait"; // someone changed the link meanwhile
                    }
                }
            } catch (Net.Why e) { how = e.getMessage(); } catch (IOException | RuntimeException | OutOfMemoryError e) { how = "bad"; }
            if (how.equals("bad") || how.equals("big")) wait = 300; // not the whole wrong file every minute
            synchronized (this) { if (link.isEmpty() || link.startsWith(url)) link = url + "\t" + how; }
            next = System.nanoTime() + wait * 1_000_000_000L;
        }
    }
    /** The file "notices" has one line per notice: id, tab, JSON. An empty text asks for them, "id\njson" puts one there and "id\n" takes it off. */
    private synchronized String notice(String text) {
        String old = Core.readText(new File(core.dir, "notices"));
        if (text.isEmpty()) return "list\n" + old;
        int cut = text.indexOf('\n'); String n = cut < 0 ? text : text.substring(0, cut), json = cut < 0 ? "" : text.substring(cut + 1);
        if (!n.matches("[0-9A-Za-z]{1,24}") || !json.matches("\\P{Cntrl}*")) return "failed";
        List<String> l = new ArrayList<>(); for (String x : old.split("\n")) if (!x.isEmpty() && !x.startsWith(n + "\t")) l.add(x);
        if (!json.isEmpty()) l.add(n + "\t" + json);
        StringBuilder o = new StringBuilder(); for (String x : l.subList(Math.max(0, l.size() - 50), l.size())) o.append(o.length() > 0 ? "\n" : "").append(x);
        try { core.writeSafely("notices", Core.utf8(o.toString())); } catch (IOException e) { return "failed"; }
        core.news(core.notices); return "ok";
    }
    /** The last line is what the page said about its size: "1920x1080", a space, and how it hangs. */
    private synchronized String hello() {
        String[] r = report == null ? new String[0] : report.split("\n", -1); int tab = r.length > 2 ? r[2].indexOf('\t') : -1;
        return "VFLOWBOARD\n" + id + "\n" + port + "\n" + name + "\n" + (tab < 0 ? "" : r[2].substring(tab + 1).replace('\t', ' '));
    }
    /** How the screen hangs: "" (automatic), "no", "right", "left", "over" or the size of a billboard ("dots:1400x400+0+0", "fill:1400x400"), kept in the file "turn". */
    synchronized boolean turn(String t) {
        if (!t.matches("|no|right|left|over|(dots|fill):\\d{2,4}x\\d{2,4}(\\+\\d{1,4}\\+\\d{1,4})?")) return false;
        try { core.writeSafely("turn", Core.utf8(t)); return true; } catch (IOException e) { return false; }
    }
    /** The key for a right code. Five wrong ones change the code, so guessing leads nowhere. */
    private synchronized String pairWith(String c) {
        if (!c.equals(code)) { if (++wrong >= 5) { code = newCode(); wrong = 0; } return "wrong"; }
        String key = Core.randomHex(64); keys.add(key); if (keys.size() > 50) keys.remove(0);
        wrong = 0; code = newCode(); save(); return key;
    }
    private synchronized boolean knows(String key) { return key.length() == 64 && keys.contains(key); }

    static InetAddress myAddress() {
        try (DatagramSocket s = new DatagramSocket()) {
            s.connect(InetAddress.getByAddress(new byte[] { (byte) 192, 0, 2, 1 }), 9); // sends nothing, only asks which address would be used
            InetAddress a = s.getLocalAddress(); return a instanceof Inet4Address && !a.isAnyLocalAddress() && !a.isLoopbackAddress() ? a : null;
        } catch (IOException | RuntimeException e) { return null; }
    }

    // ---- This device as a screen
    void listen() {
        ServerSocket s;
        try { s = open(PORT); } catch (IOException e) { try { s = open(0); } catch (IOException f) { return; } }
        synchronized (this) { port = s.getLocalPort(); }
        Core.serve(s, 16, this::answer);
        Core.thread(this::follow);
        Core.thread(() -> {
            try (DatagramSocket u = new DatagramSocket(PORT)) {
                byte[] b = new byte[64];
                while (true) {
                    DatagramPacket p = new DatagramPacket(b, b.length);
                    try {
                        u.receive(p);
                        if (new String(b, 0, p.getLength(), StandardCharsets.UTF_8).equals(CALL)) { byte[] h = Core.utf8(hello()); u.send(new DatagramPacket(h, h.length, p.getSocketAddress())); }
                    } catch (IOException e) { Core.pause(200); }
                }
            } catch (IOException e) { /* taken: the address can still be typed */ }
        });
    }
    private static ServerSocket open(int port) throws IOException {
        ServerSocket s = new ServerSocket(); s.setReuseAddress(true);
        try { s.bind(new InetSocketAddress(port), 16); } catch (IOException e) { s.close(); throw e; }
        return s;
    }
    private void answer(Core.Request r, OutputStream out) throws IOException {
        // Browsers name the page a request comes from; a board maker never does.
        if (r.headers.containsKey("origin")) { Core.none(out, "403 Forbidden"); return; }
        String what = r.method + " " + r.path;
        if (what.equals("GET /hello")) Core.text(out, hello());
        else if (what.equals("POST /pair")) { String c = r.text(20).trim(); Core.pause(400); Core.text(out, pairWith(c)); }
        else if (what.equals("POST /show")) {
            if (!knows(r.header("x-key"))) { Core.text(out, "key"); return; }
            String done = "ok";
            try { core.writeSafely("screen.json", Core.utf8(Pack.read(core, r.body))); core.news(core.shows); } catch (IOException e) { done = "failed"; }
            Core.text(out, done);
        } else if (what.equals("POST /part")) {
            String a = "ok"; if (!knows(r.header("x-key"))) a = "key"; else if (r.body.left > Parts.MOST) a = "file"; else try { core.parts.install(Core.readAll(r.body, Parts.MOST)); } catch (Parts.Bad e) { a = e.getMessage(); }
            Core.text(out, a);
        } else if (what.equals("POST /renew")) { boolean k = knows(r.header("x-key")); if (k) core.news(core.renewed); Core.text(out, k ? "ok" : "key");
        } else if (what.equals("POST /status") || what.equals("POST /notice") || what.equals("POST /link") || what.equals("POST /turn")) Core.text(out, !knows(r.header("x-key")) ? "key" : r.path.equals("/status") ? status() : r.path.equals("/turn") ? turned(r.text(20)) : r.path.equals("/link") ? link(r.text(5000)) : notice(r.text(5000)));
        else Core.none(out, "404 Not Found");
    }

    // ---- This device as a board maker
    private static void entry(Map<String, String> found, String hello, InetAddress ip) {
        String[] l = hello.split("\r?\n");
        if (l.length < 4 || !l[0].equals("VFLOWBOARD") || !l[1].matches("[0-9a-fA-F]{16}") || !l[2].matches("[0-9]{1,5}")) return;
        if (!found.containsKey(l[1]) || ip.isLoopbackAddress()) found.put(l[1], "{\"id\":" + Core.json(l[1]) + ",\"name\":" + Core.json(l[3]) + ",\"addr\":" + Core.json(ip.getHostAddress() + ":" + l[2]) + ",\"size\":" + Core.json(l.length > 4 ? l[4] : "") + "}");
    }
    /** Screens that answer: all on this network, or the one at an address someone typed. */
    static String find(String addr) {
        Map<String, String> found = new LinkedHashMap<>();
        if (!addr.isEmpty()) { try { InetSocketAddress to = address(addr); entry(found, call(to, "GET", "/hello", "", 0, o -> { }), to.getAddress()); } catch (IOException | RuntimeException e) { /* nobody there */ } }
        else try (DatagramSocket s = new DatagramSocket()) {
            s.setBroadcast(true); s.setSoTimeout(200);
            Set<InetAddress> to = new LinkedHashSet<>();
            to.add(InetAddress.getByAddress(new byte[] { -1, -1, -1, -1 })); to.add(InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }));
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) if (n.isUp()) for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null) to.add(a.getBroadcast());
            byte[] c = Core.utf8(CALL), b = new byte[500];
            for (InetAddress t : to) try { s.send(new DatagramPacket(c, c.length, t, PORT)); } catch (IOException e) { /* no such network now */ }
            for (long end = System.nanoTime() + 900_000_000L; System.nanoTime() < end; ) {
                DatagramPacket p = new DatagramPacket(b, b.length);
                try { s.receive(p); entry(found, new String(b, 0, p.getLength(), StandardCharsets.UTF_8), p.getAddress()); } catch (IOException e) { /* quiet */ }
            }
        } catch (IOException | RuntimeException e) { /* no network */ }
        StringBuilder o = new StringBuilder("["); for (String f : found.values()) o.append(o.length() > 1 ? "," : "").append(f);
        return o.append("]").toString();
    }
    private static InetSocketAddress address(String a) throws IOException {
        a = a.trim(); if (a.startsWith("http://")) a = a.substring(7); while (a.endsWith("/")) a = a.substring(0, a.length() - 1);
        int c = a.indexOf(':'), port = PORT; if (c >= 0) { try { port = Integer.parseInt(a.substring(c + 1)); } catch (NumberFormatException e) { throw new IOException("port"); } a = a.substring(0, c); }
        if (a.isEmpty() || port < 1 || port > 65535) throw new IOException("address");
        for (InetAddress i : InetAddress.getAllByName(a)) if (i instanceof Inet4Address) return new InetSocketAddress(i, port);
        throw new UnknownHostException(a);
    }
    private interface Sender { void send(OutputStream o) throws IOException; }
    private static String call(InetSocketAddress to, String method, String path, String key, long len, Sender body) throws IOException {
        try (Socket s = new Socket()) {
            s.connect(to, 4000); s.setSoTimeout(path.equals("/show") ? 60000 : 8000);
            OutputStream out = s.getOutputStream();
            out.write(Core.utf8(method + " " + path + " HTTP/1.1\r\nHost: " + to.getAddress().getHostAddress() + ":" + to.getPort() + "\r\nContent-Length: " + len + "\r\nConnection: close\r\n" + (key.isEmpty() ? "" : "X-Key: " + key + "\r\n") + "\r\n"));
            IOException broke = null; try { body.send(out); out.flush(); } catch (IOException e) { broke = e; } // it may have answered early
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try { Core.copy(s.getInputStream(), o, 300000); } catch (IOException e) { if (o.size() == 0) throw e; }
            String t = o.toString("UTF-8"); int cut = t.indexOf("\r\n\r\n"); if (cut < 0) throw broke != null ? broke : new IOException("answer");
            return t.substring(cut + 4);
        }
    }
    static String pair(String addr, String code) {
        byte[] c = Core.utf8(code); try { return call(address(addr), "POST", "/pair", "", c.length, o -> o.write(c)); } catch (IOException | RuntimeException e) { return "none"; }
    }
    /** "/status" or "/notice" at a screen that knows the key; "none" if it doesn't answer. */
    /** Gives a screen the parts that were updated here, then has it load its page again. */
    String sendParts(String addr, String key) {
        if (!key.matches("[0-9a-fA-F]*")) return "key"; boolean fresh = false;
        for (byte[] b : core.parts.files()) {
            String a; try { a = call(address(addr), "POST", "/part", key, b.length, o -> o.write(b)); } catch (IOException | RuntimeException e) { return "none"; }
            if (a.equals("ok")) fresh = true; else if (!a.equals("old")) return a;
        }
        return fresh ? ask("/renew", addr, key, "") : "ok";
    }
    static String ask(String path, String addr, String key, String text) {
        if (!key.matches("[0-9a-fA-F]*")) return "key";
        byte[] b = Core.utf8(text); try { return call(address(addr), "POST", path, key, b.length, o -> o.write(b)); } catch (IOException | RuntimeException e) { return "none"; }
    }
    String send(String addr, String key, List<String> files, String show) {
        if (!key.matches("[0-9a-fA-F]*")) return "key";
        try {
            long[] size = new long[1]; byte[] head = Pack.head(core, files, show, size);
            String a = call(address(addr), "POST", "/show", key, size[0], o -> Pack.write(core, head, files, o));
            return a.equals("ok") || a.equals("key") ? a : "failed";
        } catch (IOException | RuntimeException e) { return "failed"; }
    }
}
