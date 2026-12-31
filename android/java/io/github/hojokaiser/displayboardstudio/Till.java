package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Reading prices from the shop's till, as src/till.rs does. The keys stay in the file "till" of the app and are never given to the page. */
final class Till {
    private static final String API = "1"; private static final String[] OWN = { "loyverse", "zoho-inventory", "zoho-books" };
    private static String pass, passOf; private static long until;
    /** For the tests: a pretend till on this device. */
    private static String at(String real) { String t = System.getProperty("dbs.till.test", ""); return t.matches("http://127\\.0\\.0\\.1:\\d{1,5}") ? t : real; }
    private static String field(String json, String name) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"" + name + "\"\\s*:\\s*(?:\"([^\"]*)\"|(\\d+))").matcher(json); return !m.find() ? "" : m.group(1) != null ? m.group(1).replace("\\/", "/") : m.group(2); }
    private static int version(String json) { try { return Integer.parseInt(field(json, "version")); } catch (NumberFormatException e) { return 0; } }
    private static boolean plain(String s) { return s.matches("[A-Za-z0-9._~-]{1,499}"); }
    private static String utf8(byte[] b) { return new String(b, StandardCharsets.UTF_8); }

    private static String signed(Core core, String data) throws Net.Why {
        int n = data.indexOf('\n', 10); if (!data.startsWith("VFLOWTILL\n") || n < 0) throw new Net.Why("file"); String json = data.substring(n + 1);
        if (!core.parts.byMakers(Core.utf8(json), data.substring(10, n))) throw new Net.Why("sign"); if (!field(json, "api").equals(API)) throw new Net.Why("app");
        String id = field(json, "id"); if (id.equals("file") || !id.matches("[a-z0-9-]+")) throw new Net.Why("file"); return json;
    }
    /** Every system this copy knows, the newest file of each. */
    private static Map<String, String> systems(Core core) throws Net.Why {
        Map<String, String> l = new LinkedHashMap<>();
        for (String o : OWN) try (InputStream in = core.assets.open("till-" + o + ".json")) { l.put(o, utf8(Core.readAll(in, 1 << 16))); } catch (IOException e) { throw new Net.Why("file"); }
        File[] more = new File(core.dir, "tills").listFiles(); if (more == null) return l; Arrays.sort(more);
        for (File f : more) try { String j = signed(core, Core.readText(f)), id = field(j, "id"); if (!l.containsKey(id) || version(j) > version(l.get(id))) l.put(id, j); } catch (Net.Why e) { /* not used */ }
        return l;
    }
    private static String[] saved(Core core, String kind) throws Net.Why {
        for (String l : Core.readText(new File(core.dir, "till")).split("\n")) if (l.startsWith(kind + "\t")) return l.split("\t");
        throw new Net.Why("none");
    }
    private static synchronized void keep(Core core, String kind, List<String> values) throws Net.Why {
        StringBuilder o = new StringBuilder(); for (String l : Core.readText(new File(core.dir, "till")).split("\n")) if (!l.isEmpty() && !l.startsWith(kind + "\t")) o.append(l).append('\n');
        if (!values.isEmpty()) { o.append(kind); for (String v : values) { if (v.matches("(?s).*[\\t\\r\\n].*")) throw new Net.Why("bad"); o.append('\t').append(v); } o.append('\n'); }
        pass = null; try { core.writeSafely("till", Core.utf8(o.toString())); } catch (IOException e) { throw new Net.Why("save"); }
    }
    private static String token(String url, String form) throws Net.Why {
        int path = url.indexOf('/', 8); String t = utf8(Net.get(at(url.substring(0, path)) + url.substring(path), false, 1 << 20, 40, null, form).body);
        if (!plain(field(t, "access_token"))) throw new Net.Why("key"); return t;
    }
    private static synchronized String pass(String[] k) throws Net.Why {
        if (pass == null || !k[0].equals(passOf) || System.nanoTime() - until > 0) {
            pass = field(token(k[4], "grant_type=refresh_token&client_id=" + k[5] + "&client_secret=" + k[6] + "&refresh_token=" + k[7]), "access_token"); passOf = k[0]; until = System.nanoTime() + 3000L * 1_000_000_000L;
        }
        return pass;
    }
    private static synchronized void forget() { pass = null; }

    private static void connect(Core core, String kind, List<String> values) throws Net.Why {
        String s = systems(core).get(kind); if (s == null) throw new Net.Why("bad"); String header = field(s, "header"), auth = field(s, "auth"), host = field(s, "host"), paths = field(s, "paths"), places = field(s, "signin"); Map<String, String> v = new HashMap<>();
        for (String x : values) { int c = x.indexOf('='); if (c < 0) continue; String n = x.substring(0, c), t = x.substring(c + 1); if (!plain(t)) throw new Net.Why("bad"); v.put(n, t); auth = auth.replace("{" + n + "}", t); host = host.replace("{" + n + "}", t); paths = paths.replace("{" + n + "}", t); }
        List<String> all = new ArrayList<>();
        if (!places.isEmpty()) {
            String url = null; for (String p : places.split(" ")) if (p.startsWith(v.get("region") + "=")) url = p.substring(p.indexOf('=') + 1); if (url == null) throw new Net.Why("bad");
            String t = token(url, "grant_type=authorization_code&client_id=" + v.get("client") + "&client_secret=" + v.get("secret") + "&code=" + v.get("code")), refresh = field(t, "refresh_token"), like = field(s, "hosttype");
            if (!plain(refresh)) throw new Net.Why("key"); if (!like.isEmpty()) { host = field(t, field(s, "hostfrom")); if (!host.startsWith(like)) throw new Net.Why("http"); }
            all.addAll(Arrays.asList(url, v.get("client"), v.get("secret"), refresh));
        }
        if (!host.startsWith("https://") || !plain(host.substring(8)) || !paths.startsWith("/")) throw new Net.Why("bad");
        all.addAll(0, Arrays.asList((header.isEmpty() ? "Authorization" : header) + ": " + auth, host, paths)); keep(core, kind, all);
    }
    static Net.Answer ask(Core core, String text) throws Net.Why {
        int n = text.indexOf('\n'); String what = n < 0 ? text : text.substring(0, n), rest = n < 0 ? "" : text.substring(n + 1); List<String> l = new ArrayList<>(); for (String x : rest.split("\n", -1)) l.add(x.trim());
        String kind = l.get(0), a = l.size() > 1 ? l.get(1) : ""; Net.Answer ok = new Net.Answer(); ok.status = 200;
        switch (what) {
            case "list": { StringBuilder o = new StringBuilder(); for (String s : systems(core).values()) o.append(o.length() == 0 ? "[" : ",").append(s); ok.body = Core.utf8(o + "]"); return ok; }
            case "add": {
                String j = signed(core, rest), id = field(j, "id"), was = systems(core).get(id); if (was != null && version(was) >= version(j)) throw new Net.Why("old");
                new File(core.dir, "tills").mkdirs(); try { core.writeSafely("tills/" + id + ".till", Core.utf8(rest)); } catch (IOException e) { throw new Net.Why("room"); } return ok;
            }
            case "drop": keep(core, kind, new ArrayList<>()); return ok;
            case "set": if (kind.equals("file")) throw new Net.Why("android"); connect(core, kind, l.subList(1, l.size())); return ok;
            case "get": {
                String[] k = saved(core, kind); if (k.length < 4 || !a.startsWith(k[3]) || a.contains("..")) throw new Net.Why("bad"); String url = at(k[2]) + a;
                if (k.length < 8) return Net.get(url, false, 10 << 20, 40, k[1], null);
                Net.Answer r = Net.get(url, false, 10 << 20, 40, k[1].replace("{key}", pass(k)), null);
                if (r.status == 401) { forget(); r = Net.get(url, false, 10 << 20, 40, k[1].replace("{key}", pass(k)), null); } return r;
            }
            default: throw new Net.Why("bad");
        }
    }
}
