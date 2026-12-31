package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.*;
import java.util.*;

/** Parts of the app that can be updated one at a time. The same rules and files as src/parts.rs. */
final class Parts {
    private static final int API = 4;
    static final int MOST = 3 << 20;
    private static final class Known { String id, on, name; int version; List<String> files; }
    private static final class Part { String id, note; int version; String[] needs; final Map<String, byte[]> files = new HashMap<>(); }
    static final class Bad extends Exception { Bad(String w) { super(w); } }

    private final Core core; private final File dir; private final List<Known> known = new ArrayList<>(); private final String address, version; private final byte[] key;
    private Map<String, Part> on = new HashMap<>();

    Parts(Core c) {
        core = c; dir = new File(c.dir, "parts"); address = asset("updates.txt").trim(); version = asset("version.txt").trim(); key = hex(asset("parts.key").trim());
        for (String l : asset("parts.txt").split("\n")) { String[] p = l.split(";"); if (p.length < 5) continue; Known k = new Known(); k.id = p[0]; k.version = Integer.parseInt(p[1]); k.on = p[2]; k.name = p[3]; k.files = Arrays.asList(p[4].trim().split(" ")); known.add(k); }
        read();
    }
    private String asset(String n) { try (InputStream in = core.assets.open(n)) { return new String(Core.readAll(in, 1 << 20), StandardCharsets.UTF_8); } catch (IOException e) { return ""; } }
    static byte[] hex(String h) { if (h.length() % 2 != 0 || !h.matches("[0-9a-fA-F]*")) return new byte[0]; byte[] b = new byte[h.length() / 2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16); return b; }
    private Known of(String id) { for (Known k : known) if (k.id.equals(id)) return k; return null; }
    private static int number(String s) throws Bad { try { return Integer.parseInt(s); } catch (NumberFormatException e) { throw new Bad("file"); } }

    private boolean signed(byte[] all, int from, byte[] sign) {
        try {
            if (key.length != 65 || sign.length != 64) return false;
            // The curve P-256, in the way that Android 7 knows too.
            KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1")); ECParameterSpec curve = ((java.security.interfaces.ECPublicKey) g.generateKeyPair().getPublic()).getParams();
            PublicKey k = KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(new BigInteger(1, Arrays.copyOfRange(key, 1, 33)), new BigInteger(1, Arrays.copyOfRange(key, 33, 65))), curve));
            // Java wants the two numbers of the signature in DER.
            byte[] r = new BigInteger(1, Arrays.copyOf(sign, 32)).toByteArray(), s = new BigInteger(1, Arrays.copyOfRange(sign, 32, 64)).toByteArray();
            ByteArrayOutputStream d = new ByteArrayOutputStream(); d.write(0x30); d.write(r.length + s.length + 4); d.write(2); d.write(r.length); d.write(r, 0, r.length); d.write(2); d.write(s.length); d.write(s, 0, s.length);
            Signature v = Signature.getInstance("SHA256withECDSA"); v.initVerify(k); v.update(all, from, all.length - from); return v.verify(d.toByteArray());
        } catch (GeneralSecurityException | RuntimeException e) { return false; }
    }
    /** Whether the makers signed this; the signature is in hex. */
    boolean byMakers(byte[] body, String sign) { return signed(body, 0, hex(sign)); }
    private Part open(byte[] b) throws Bad {
        if (b.length < 140 || !new String(b, 0, 10, StandardCharsets.ISO_8859_1).equals("VFLOWPART\n") || b[138] != '\n') throw new Bad("file");
        if (!signed(b, 139, hex(new String(b, 10, 128, StandardCharsets.ISO_8859_1)))) throw new Bad("sign");
        int cut = 139; while (cut + 1 < b.length && !(b[cut] == '\n' && b[cut + 1] == '\n')) cut++;
        if (cut + 1 >= b.length) throw new Bad("file");
        String[] l = new String(b, 139, cut - 139, StandardCharsets.UTF_8).split("\n", -1); if (l.length < 5) throw new Bad("file");
        Part p = new Part(); p.id = l[0]; p.version = number(l[1]); p.note = l[3];
        String[] n = l[2].split(" "); if (!n[0].equals("" + API)) throw new Bad("app"); p.needs = Arrays.copyOfRange(n, 1, n.length);
        Known k = of(p.id); if (k == null) throw new Bad("app");
        int at = cut + 2;
        for (int i = 4; i < l.length; i++) {
            int c = l[i].indexOf(' '); if (c < 0) throw new Bad("file"); String name = l[i].substring(0, c); int size = number(l[i].substring(c + 1));
            if (!k.files.contains(name)) throw new Bad("app"); if (size < 0 || size > b.length - at) throw new Bad("file");
            p.files.put(name, Arrays.copyOfRange(b, at, at + size)); at += size;
        }
        if (at != b.length) throw new Bad("file");
        return p;
    }
    private File file(String id, String end) { return new File(dir, id + "." + end); }
    private static byte[] all(File f) { try (InputStream in = new FileInputStream(f)) { return Core.readAll(in, MOST); } catch (IOException e) { return null; } }
    private synchronized void read() {
        Map<String, Part> now = new HashMap<>();
        for (Known k : known) {
            byte[] b = all(file(k.id, "flowpart")); if (b == null) continue; Part p = null;
            try { p = open(b); } catch (Bad e) { /* thrown away below */ }
            if (p != null && p.id.equals(k.id) && p.version > k.version) now.put(k.id, p); else { file(k.id, "flowpart").delete(); file(k.id, "old").delete(); }
        }
        on = now;
    }
    synchronized byte[] file(String name) { for (Part p : on.values()) if (p.files.containsKey(name)) return p.files.get(name); return null; }
    synchronized String list() {
        StringBuilder t = new StringBuilder(address + "\t" + API + "\t" + version + "\t" + Core.readText(new File(dir, "failed")).trim() + "\n");
        for (Known k : known) { Part p = on.get(k.id); t.append(k.id).append('\t').append(k.name).append('\t').append(p == null ? k.version : p.version).append('\t').append(k.version).append('\t').append(p == null ? "" : p.note).append('\n'); }
        return t.toString();
    }
    private boolean started() { return Core.readText(new File(dir, "trial")).startsWith("started"); }
    private List<String> trial() { String[] l = Core.readText(new File(dir, "trial")).split("\n"); return new ArrayList<>(Arrays.asList(l).subList(Math.min(1, l.length), l.length)); }
    private void setTrial(boolean started, List<String> ids) {
        if (ids.isEmpty()) { new File(dir, "trial").delete(); return; }
        StringBuilder t = new StringBuilder(started ? "started" : "new"); for (String i : ids) t.append('\n').append(i);
        try { core.writeSafely("parts/trial", Core.utf8(t.toString())); } catch (IOException e) { /* then without a trial */ }
    }
    private int version(String id) { Part p = on.get(id); Known k = of(id); return p != null ? p.version : k != null ? k.version : 0; }
    synchronized String install(byte[] b) throws Bad {
        Part p = open(b);
        if (p.version <= version(p.id)) throw new Bad("old");
        for (String n : p.needs) { String[] x = n.split(":"); if (x.length != 2) throw new Bad("file"); if (version(x[0]) < number(x[1])) throw new Bad("needs"); }
        try {
            dir.mkdirs(); byte[] was = all(file(p.id, "flowpart")); if (was != null) core.writeSafely("parts/" + p.id + ".old", was);
            core.writeSafely("parts/" + p.id + ".flowpart", b);
        } catch (IOException e) { throw new Bad("room"); }
        new File(dir, "failed").delete(); List<String> ids = trial(); if (!ids.contains(p.id)) ids.add(p.id); setTrial(false, ids); read(); return p.id;
    }
    synchronized void undo(String id) {
        if (of(id) == null) return;
        File f = file(id, "flowpart"); if (!file(id, "old").renameTo(f)) f.delete();
        List<String> ids = trial(); ids.remove(id); setTrial(false, ids); read();
    }
    private boolean runs(String id, String page) { Known k = of(id); return k != null && (k.on.equals("both") || k.on.equals(page)); }
    synchronized void starting(String page) {
        List<String> bad = new ArrayList<>(), ids = trial(); for (String i : ids) if (runs(i, page)) bad.add(i);
        if (bad.isEmpty()) return; if (!started()) { setTrial(true, ids); return; }
        StringBuilder t = new StringBuilder(); for (String i : bad) { undo(i); t.append(i).append(' '); }
        try { core.writeSafely("parts/failed", Core.utf8(t.toString().trim())); } catch (IOException e) { /* only a note */ }
    }
    synchronized void works(String page) { List<String> left = new ArrayList<>(); for (String i : trial()) if (!runs(i, page)) left.add(i); setTrial(false, left); }
    synchronized boolean onTrial() { return started(); }
    synchronized List<byte[]> files() { List<byte[]> l = new ArrayList<>(); for (Known k : known) if (on.containsKey(k.id)) { byte[] b = all(file(k.id, "flowpart")); if (b != null) l.add(b); } return l; }
}
