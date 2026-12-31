package io.github.hojokaiser.displayboardstudio;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Pictures and videos, and the .displayboard file that carries a board with them. The format is described in src/pack.rs. */
final class Pack {
    private static final Map<String, String> KINDS = new HashMap<>();
    static {
        String[] k = { "jpg", "image/jpeg", "jpeg", "image/jpeg", "png", "image/png", "webp", "image/webp", "gif", "image/gif", "bmp", "image/bmp", "avif", "image/avif",
            "mp4", "video/mp4", "m4v", "video/mp4", "webm", "video/webm", "mov", "video/quicktime", "mkv", "video/x-matroska", "ogv", "video/ogg",
            "mp3", "audio/mpeg", "m4a", "audio/mp4", "aac", "audio/aac", "ogg", "audio/ogg", "oga", "audio/ogg", "opus", "audio/ogg", "wav", "audio/wav", "flac", "audio/flac" };
        for (int i = 0; i < k.length; i += 2) KINDS.put(k[i], k[i + 1]);
    }
    static String mediaType(String name) { return name.matches("[0-9a-f]{16}\\.[a-z0-9]{3,4}") ? KINDS.get(name.substring(17)) : null; }

    /** Copies exactly size bytes into media/name; nothing stays behind if that fails. */
    private static void save(Core c, String name, long size, InputStream from) throws IOException {
        File tmp = new File(c.media, name + "." + Core.randomHex(6)); boolean done = false;
        try {
            try (FileOutputStream f = new FileOutputStream(tmp)) { if (Core.copy(from, f, size) != size) throw new EOFException(); f.getFD().sync(); }
            done = tmp.renameTo(new File(c.media, name)); if (!done) throw new IOException("rename");
        } finally { if (!done) tmp.delete(); }
    }
    static String store(Core c, String ext, Core.Body body) throws IOException {
        if (!KINDS.containsKey(ext)) throw new IOException("type");
        String name = Core.randomHex(16) + "." + ext; save(c, name, body.left, body); return name;
    }
    /** Deletes the app's own copies that no board uses any more. */
    static void clean(Core c, Set<String> keep) {
        String used = Core.readText(new File(c.dir, "shows.json")) + Core.readText(new File(c.dir, "screen.json"));
        File[] all = c.media.listFiles(); if (all == null) return;
        for (File f : all) if (System.currentTimeMillis() - f.lastModified() > 600000 && !keep.contains(f.getName()) && !used.contains(f.getName())) f.delete();
    }
    /** The start of a .displayboard file; size[0] becomes the size of the whole file. */
    static byte[] head(Core c, List<String> files, String show, long[] size) throws IOException {
        StringBuilder l = new StringBuilder(); long total = 0;
        for (String f : files) {
            File m = new File(c.media, f); if (mediaType(f) == null || !m.isFile()) throw new IOException("name");
            l.append(f).append(' ').append(m.length()).append('\n'); total += m.length();
        }
        byte[] part = Core.utf8(l + "\n" + show), start = Core.utf8(String.format(Locale.ROOT, "VFLOWBOARD\n%012d", part.length)), all = Arrays.copyOf(start, start.length + part.length);
        System.arraycopy(part, 0, all, start.length, part.length); size[0] = total + all.length; return all;
    }
    static void write(Core c, byte[] head, List<String> files, OutputStream out) throws IOException {
        out.write(head);
        for (String f : files) try (InputStream in = new FileInputStream(new File(c.media, f))) { Core.copy(in, out, Long.MAX_VALUE); }
        out.flush();
    }
    /** Unpacks a .displayboard file and gives back the board. */
    static String read(Core c, InputStream from) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        if (Core.copy(from, o, 23) != 23) throw new EOFException();
        String start = o.toString("UTF-8"); if (!start.matches("VFLOWBOARD\n[0-9]{12}")) throw new IOException("not a Display Board Studio file");
        long len = Long.parseLong(start.substring(11)); if (len >= 50 << 20) throw new IOException("too long");
        o.reset(); if (Core.copy(from, o, len) != len) throw new EOFException();
        String part = new String(o.toByteArray(), StandardCharsets.UTF_8); int cut = part.startsWith("\n") ? -1 : part.indexOf("\n\n");
        if (cut < 0 && !part.startsWith("\n")) throw new IOException("list");
        String show = part.substring(cut < 0 ? 1 : cut + 2); if (!show.startsWith("{")) throw new IOException("show");
        if (cut > 0) for (String line : part.substring(0, cut).split("\n")) {
            String[] p = line.split(" "); if (p.length != 2 || mediaType(p[0]) == null || !p[1].matches("[0-9]{1,15}")) throw new IOException("list");
            long size = Long.parseLong(p[1]); File have = new File(c.media, p[0]);
            // Names are random and never reused, so a file of the same name and size is the same file.
            if (have.isFile() && have.length() == size) { if (Core.copy(from, null, size) != size) throw new EOFException(); } else save(c, p[0], size, from);
        }
        return show;
    }
}
