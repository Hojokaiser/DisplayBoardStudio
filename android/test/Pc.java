package io.github.hojokaiser.displayboardstudio;
import java.io.*;
/** Runs the Android app's service on a PC: Pc <data folder> <ui folder>. With "watch" as the folder it does a round of the phone's watcher for each line it reads. */
public final class Pc {
    public static void main(String[] a) throws Exception {
        File d = new File(a[0]); d.mkdirs();
        if (a[1].equals("watch")) {
            Watch w = new Watch(d); BufferedReader in = new BufferedReader(new InputStreamReader(System.in)); System.out.println("ready");
            while (in.readLine() != null) { StringBuilder s = new StringBuilder(); String l = w.round((tag, title, text) -> s.append(" [").append(title).append(": ").append(text).append("]")); System.out.println((l + s).replace("\n", " | ")); }
            return;
        }
        System.out.println(new Core(d, n -> new FileInputStream(n.equals("version.txt") ? new File(a[1], "../VERSION") : new File(a[1], n))).start());
        Thread.sleep(Long.MAX_VALUE);
    }
}
