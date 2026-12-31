package io.github.hojokaiser.displayboardstudio;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Lets the app that a picture or video is shared with read that one, and nothing else. */
public final class ShareFiles extends ContentProvider {
    static Uri link(Context c, File f) { return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".share").appendPath(f.getName()).build(); }
    /** "Board 2 of 3.mp4" is 2. */
    static long number(File f) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("([0-9]{1,6}) of [0-9]+\\.(mp4|jpg|png)$").matcher(f.getName()); return m.find() ? Long.parseLong(m.group(1)) : 0; }
    private File file(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment(); if (u.getPathSegments().size() != 1 || !Core.shareable(n)) throw new FileNotFoundException();
        File f = new File(new File(WatchService.dir(getContext()), "share"), n); if (!f.isFile()) throw new FileNotFoundException(); return f;
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return type(u.getLastPathSegment()); }
    static String type(String name) { return name == null || name.endsWith(".mp4") ? "video/mp4" : name.endsWith(".png") ? "image/png" : "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { if (!"r".equals(mode)) throw new FileNotFoundException(); return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY); }
    @Override public Cursor query(Uri u, String[] want, String s, String[] a, String order) {
        try {
            File f = file(u); MatrixCursor c = new MatrixCursor(want == null ? new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE } : want); MatrixCursor.RowBuilder r = c.newRow();
            for (String k : c.getColumnNames()) r.add(OpenableColumns.DISPLAY_NAME.equals(k) ? f.getName() : OpenableColumns.SIZE.equals(k) ? (Object) f.length() : null);
            return c;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
