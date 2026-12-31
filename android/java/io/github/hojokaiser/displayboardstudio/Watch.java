package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.net.InetAddress;
import java.util.*;

/**
 * Asks the screens how they are and says what someone should know. Nothing from Android here, so that it can be tested on a PC.
 * The page keeps the file "watch": one line per screen with id, address, key, name and what to tell (o: offline, p: not playing, t: trouble with a server or link, v: a watched number), separated by tabs. No lines: nothing to watch.
 */
final class Watch {
    /** tag: which notification this is about; text null: that trouble is over. */
    interface Teller { void tell(String tag, String title, String text); }
    private static final class State { int misses, looked; String addr, from = "", told = ""; }
    private final File dir;
    private final Map<String, State> states = new HashMap<>();

    Watch(File dir) { this.dir = dir; }
    static boolean wanted(File dir) { return !Core.readText(new File(dir, "watch")).trim().isEmpty(); }

    /** Does the person want to hear about this, on this screen? */
    private static boolean wants(String[] s, char c) { return s.length < 5 || s[4].indexOf(c) >= 0; }

    private static String network() { InetAddress a = Screens.myAddress(); if (a == null) return ""; String s = a.getHostAddress(); return s.substring(0, s.lastIndexOf('.')); }

    /** One round. Gives the line for the lasting notification. */
    synchronized String round(Teller out) {
        List<String[]> all = new ArrayList<>();
        for (String l : Core.readText(new File(dir, "watch")).split("\n")) { String[] p = l.split("\t", 5); if (p.length >= 4) all.add(p); }
        String net = network();
        if (net.isEmpty()) return "Not on a network. Watching goes on when Wi-Fi is back.";
        int good = 0, away = 0; List<String[]> quiet = new ArrayList<>();
        for (String[] s : all) {
            State st = states.get(s[0]); if (st == null) { st = new State(); st.addr = s[1]; states.put(s[0], st); }
            String a = ask(s, st);
            if (a == null) {
                st.misses++;
                // Only a network where this screen answered before can tell that it is off: at home it is simply far away.
                if (!st.from.equals(net)) away++; else if (st.misses >= 2) quiet.add(s);
                continue;
            }
            st.misses = 0; st.from = net;
            if (a.equals("key")) { say(out, st, s[0], s[3], "This screen no longer knows this phone. Connect it again with its code."); continue; }
            String[] l = a.split("\n", -1); int age = -1; try { age = Integer.parseInt(l[3]); } catch (NumberFormatException e) { /* an older version */ }
            StringBuilder bad = new StringBuilder();
            if (age < 0 || age > 60 || l.length < 6 || !l[5].equals("playing")) { if (wants(s, 'p')) bad.append("It is on, but the board isn’t playing."); else continue; }
            else for (int i = 8; i < l.length; i++) { String[] q = l[i].split("\t"); if (q.length > 0 && !q[0].isEmpty() && wants(s, q.length > 1 && q[1].equals("v") ? 'v' : 't')) bad.append(bad.length() > 0 ? "\n" : "").append(q[0]); }
            // A page that just opened needs a moment before it plays: tell it on the second round.
            if (bad.length() > 0 && bad.charAt(0) == 'I' && !st.told.equals(bad.toString()) && !st.told.equals("?")) { if (st.told.isEmpty()) st.told = "?"; else say(out, st, s[0], s[3], bad.toString()); continue; }
            if (bad.length() == 0) good++;
            say(out, st, s[0], s[3], bad.toString());
        }
        // All of them at once: rather the Wi-Fi or the power than each screen.
        boolean cared = false; for (String[] s : quiet) cared |= wants(s, 'o');
        boolean together = cared && quiet.size() > 1 && quiet.size() == all.size() - away;
        State t = states.get("*"); if (t == null) { t = new State(); states.put("*", t); }
        say(out, t, "*", "No screen answers", together ? "None of your " + quiet.size() + " screens can be reached. Check the Wi-Fi and the power there." : "");
        for (String[] s : quiet) if (!together && wants(s, 'o')) say(out, states.get(s[0]), s[0], s[3], "This screen is offline.");
        if (away == all.size()) return "Your screens aren’t on this network. Watching goes on when you are back.";
        return good == all.size() ? (good == 1 ? "Your screen is playing." : "All " + good + " screens are playing.") : good + " of " + all.size() + " screens are playing.";
    }
    /** Tells news only. */
    private static void say(Teller out, State st, String tag, String title, String text) {
        if (text.equals(st.told)) return;
        boolean had = !st.told.isEmpty() && !st.told.equals("?"); st.told = text;
        if (!text.isEmpty()) out.tell(tag, title, text); else if (had) out.tell(tag, title, null);
    }
    /** The answer, or null. A screen may have got a new address: then it is looked for once. */
    private static String ask(String[] s, State st) {
        String a = Screens.ask("/status", st.addr, s[2], "");
        if (a.equals("key") && !Screens.find(st.addr).contains("\"id\":\"" + s[0] + "\"")) a = "none"; // another screen has this address now
        if (mine(a, s[0])) { st.looked = 0; return a; }
        if (st.looked++ % 10 > 1) return null; // looking around costs battery: not every minute while nobody is there
        for (String l : Screens.find("").split("\\},\\{")) if (l.contains("\"id\":\"" + s[0] + "\"")) {
            String x = l.replaceAll(".*\"addr\":\"([^\"]*)\".*", "$1"); if (x.equals(st.addr)) continue;
            a = Screens.ask("/status", x, s[2], ""); if (mine(a, s[0])) { st.addr = x; return a; }
        }
        return null;
    }
    private static boolean mine(String a, String id) { return a.equals("key") || a.startsWith("VFLOWBOARD\n" + id + "\n"); }
}
