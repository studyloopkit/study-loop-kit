package org.studyloopkit.shell;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import org.json.JSONObject;

/**
 * Study Loop Kit — the one native plugin of the Android app. The page calls it through app/ui/native.js
 * (SLK.native), which uses the web way everywhere else. No third-party code, no permission.
 *
 *   shareText({text, title})          the share sheet with a text (Send to my assistant, a lesson link)
 *   shareFile({name, mime, data, text})   the share sheet with a file (data: base64), through a FileProvider
 *   shareFiles({files: [{name, mime, data}], text})   the share sheet with several files (the photos of a sheet)
 *   cleanCaptures() -> {removed}      deletes the camera's photos the page has read (SlkChromeClient)
 *   saveFile({name, mime, data}) -> {ok, cancelled?}   the system's "Save to…" (ACTION_CREATE_DOCUMENT)
 *   readClipboard() -> {text}         Paste the answer, the voice key
 *   writeClipboard({text})
 *   openUrl({url})                    an https page in the phone's browser (GitHub issue forms, releases)
 *   keepAwake({on})                   the screen stays on while a sheet is shown
 *   print({name})                     the system's print screen for the page as it prints (its print styles, A4),
 *                                     which offers "Save as PDF" (window.print() does nothing in a WebView)
 *   takeOpened() -> {item?}           a file, text or link the app was opened with; later ones arrive as the
 *                                     "opened" event: {kind: "file", name, mime, data} | {kind: "file", error} |
 *                                     {kind: "text", text} | {kind: "link", url}
 * Nothing here logs a text, a file or the clipboard.
 */
@CapacitorPlugin(name = "SlkNative")
public class SlkNativePlugin extends Plugin {

    private static final int MAX_IN = 40 * 1024 * 1024; // the largest file another app can hand over (pack.js limit)
    private static final int MAX_TEXT = 2 * 1024 * 1024;
    private static final String HANDLED = "org.studyloopkit.handled";
    private static final long DAY_MS = 24L * 3600L * 1000L;

    private JSObject pending = null;

    // the app starts: share files older than a day and the camera's leftovers are deleted (they may hold the child's
    // photos; review F1, F5)
    @Override
    public void load() {
        try {
            clean(new File(getContext().getCacheDir(), "share"), DAY_MS);
            SlkChromeClient.clean(getContext());
        } catch (Exception e) {
            // nothing to clean
        }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        clean(new File(getContext().getCacheDir(), "share"), DAY_MS);
    }

    // ------------------------------------------------------------------ sharing

    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", "");
        String title = call.getString("title", "");
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
        try {
            Intent chooser = Intent.createChooser(send, getContext().getString(R.string.share_with));
            getActivity().startActivity(chooser);
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("no share sheet", "none");
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        byte[] bytes = decode(call.getString("data"));
        if (bytes == null) {
            call.reject("bad data", "data");
            return;
        }
        String name = safeName(call.getString("name", "file"));
        String mime = call.getString("mime", "application/octet-stream");
        String text = call.getString("text", "");
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("cache");
            clean(dir, DAY_MS);
            File f = new File(dir, name);
            try (OutputStream out = new FileOutputStream(f)) {
                out.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            if (text != null && !text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            send.setClipData(ClipData.newRawUri(name, uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, getContext().getString(R.string.share_with));
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("could not share the file", "share");
        }
    }

    // several files (the photos of a sheet) with a text: chat apps take pictures (review F12)
    @PluginMethod
    public void shareFiles(PluginCall call) {
        JSArray files = call.getArray("files");
        String text = call.getString("text", "");
        if (files == null || files.length() == 0) {
            call.reject("no files", "data");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("cache");
            clean(dir, DAY_MS);
            ArrayList<Uri> uris = new ArrayList<>();
            String type = null;
            ClipData clip = null;
            for (int i = 0; i < files.length() && i < 20; i++) {
                JSONObject o = files.getJSONObject(i);
                byte[] bytes = decode(o.optString("data", null));
                if (bytes == null) throw new Exception("data");
                String name = safeName(o.optString("name", "file"));
                String mime = o.optString("mime", "application/octet-stream");
                File f = new File(dir, name);
                try (OutputStream out = new FileOutputStream(f)) {
                    out.write(bytes);
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
                uris.add(uri);
                type = type == null ? mime : (type.equals(mime) ? type : (type.startsWith("image/") && mime.startsWith("image/") ? "image/*" : "*/*"));
                if (clip == null) clip = ClipData.newRawUri(name, uri);
                else clip.addItem(new ClipData.Item(uri));
            }
            Intent send = new Intent(uris.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE);
            send.setType(type);
            if (uris.size() == 1) send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            if (text != null && !text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            send.setClipData(clip);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, getContext().getString(R.string.share_with));
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("could not share the files", "share");
        }
    }

    // the camera's full-size photos the page no longer needs (it kept a smaller copy without EXIF)
    @PluginMethod
    public void cleanCaptures(PluginCall call) {
        JSObject r = new JSObject();
        r.put("removed", SlkChromeClient.clean(getContext()));
        call.resolve(r);
    }

    // ------------------------------------------------------------------ saving

    @PluginMethod
    public void saveFile(PluginCall call) {
        if (decode(call.getString("data")) == null) {
            call.reject("bad data", "data");
            return;
        }
        Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType(call.getString("mime", "application/octet-stream"));
        pick.putExtra(Intent.EXTRA_TITLE, safeName(call.getString("name", "file")));
        try {
            startActivityForResult(call, pick, "savePicked");
        } catch (Exception e) {
            call.reject("no file picker", "none");
        }
    }

    @ActivityCallback
    private void savePicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != android.app.Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject r = new JSObject();
            r.put("ok", false);
            r.put("cancelled", true);
            call.resolve(r);
            return;
        }
        final Uri uri = data.getData();
        final byte[] bytes = decode(call.getString("data"));
        execute(() -> {
            JSObject r = new JSObject();
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null || bytes == null) throw new Exception("no stream");
                out.write(bytes);
                r.put("ok", true);
            } catch (Exception e) {
                r.put("ok", false);
            }
            call.resolve(r);
        });
    }

    // ------------------------------------------------------------------ clipboard, links, screen

    @PluginMethod
    public void readClipboard(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject r = new JSObject();
            String text = "";
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip() && cm.getPrimaryClip() != null && cm.getPrimaryClip().getItemCount() > 0) {
                    CharSequence cs = cm.getPrimaryClip().getItemAt(0).coerceToText(getContext());
                    text = cs == null ? "" : cs.toString();
                }
            } catch (Exception e) {
                text = "";
            }
            r.put("text", text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void writeClipboard(PluginCall call) {
        final String text = call.getString("text", "");
        getActivity().runOnUiThread(() -> {
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null) throw new Exception("no clipboard");
                cm.setPrimaryClip(ClipData.newPlainText(getContext().getString(R.string.app_name), text));
                call.resolve();
            } catch (Exception e) {
                call.reject("no clipboard", "none");
            }
        });
    }

    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("only https addresses", "url");
            return;
        }
        try {
            Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            view.addCategory(Intent.CATEGORY_BROWSABLE);
            getActivity().startActivity(view);
            call.resolve();
        } catch (Exception e) {
            call.reject("no browser", "none");
        }
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    // ------------------------------------------------------------------ printing (Download as PDF)

    @PluginMethod
    public void print(PluginCall call) {
        String raw = call.getString("name", "study-loop");
        final String job = (raw == null || raw.trim().isEmpty() ? "study-loop" : raw.trim()).replaceAll("[\\p{Cntrl}<>:\"/\\\\|?*]+", " ");
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                WebView view = getBridge().getWebView();
                if (pm == null || view == null) {
                    call.reject("no print service", "none");
                    return;
                }
                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(job);
                PrintAttributes attrs = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build();
                pm.print(job, adapter, attrs);
                call.resolve();
            } catch (Exception e) {
                call.reject("no print service", "none");
            }
        });
    }

    // ------------------------------------------------------------------ files and links from other apps

    @PluginMethod
    public void takeOpened(PluginCall call) {
        JSObject r = new JSObject();
        synchronized (this) {
            if (pending != null) r.put("item", pending);
            pending = null;
        }
        call.resolve(r);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || intent.getBooleanExtra(HANDLED, false)) return;
        String action = intent.getAction();
        if (!Intent.ACTION_VIEW.equals(action) && !Intent.ACTION_SEND.equals(action)) return;
        intent.putExtra(HANDLED, true); // the same intent comes back when the activity is made again
        final Intent in = intent;
        execute(() -> deliver(read(in)));
    }

    private void deliver(JSObject item) {
        if (item == null) return;
        synchronized (this) {
            if (!hasListeners("opened")) {
                pending = item; // the page asks with takeOpened() once it has started
                return;
            }
        }
        notifyListeners("opened", item);
    }

    private JSObject read(Intent intent) {
        String action = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
            if (uri != null && "https".equals(uri.getScheme())) {
                JSObject o = new JSObject();
                o.put("kind", "link");
                o.put("url", uri.toString());
                return o;
            }
        } else if (Intent.ACTION_SEND.equals(action)) {
            Object s = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (s instanceof Uri) uri = (Uri) s;
            if (uri == null) {
                CharSequence t = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (t == null) return null;
                String text = t.toString();
                JSObject o = new JSObject();
                o.put("kind", "text");
                o.put("text", text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text);
                return o;
            }
        }
        if (uri == null || !"content".equals(uri.getScheme())) return null;
        JSObject o = new JSObject();
        o.put("kind", "file");
        ContentResolver cr = getContext().getContentResolver();
        o.put("name", displayName(cr, uri));
        String mime = cr.getType(uri);
        o.put("mime", mime == null ? "" : mime);
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) throw new Exception("no stream");
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[65536];
            int n;
            while ((n = in.read(chunk)) > 0) {
                if (buf.size() + n > MAX_IN) {
                    o.put("error", "too_big");
                    return o;
                }
                buf.write(chunk, 0, n);
            }
            o.put("data", Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP));
        } catch (Exception e) {
            o.put("error", "unreadable");
        }
        return o;
    }

    // ------------------------------------------------------------------ small helpers

    private static byte[] decode(String b64) {
        if (b64 == null) return null;
        try {
            return Base64.decode(b64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    // a file name the share sheet and "Save to…" can show: letters, digits, dot, dash, underscore
    private static String safeName(String name) {
        String s = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]+", "-").replaceAll("^[.-]+", "");
        if (s.length() > 80) s = s.substring(s.length() - 80);
        return s.isEmpty() ? "file" : s;
    }

    private static String displayName(ContentResolver cr, Uri uri) {
        try (Cursor c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String s = c.getString(0);
                if (s != null) return s;
            }
        } catch (Exception e) {
            // a provider without names
        }
        String last = uri.getLastPathSegment();
        return last == null ? "" : last;
    }

    // files handed to the share sheet are kept a day (the receiving app may read them a little later); deleted at
    // the next share, the next start and every return to the app after that
    private static void clean(File dir, long age) {
        File[] old = dir.listFiles();
        if (old == null) return;
        long now = System.currentTimeMillis();
        for (File f : old) {
            if (now - f.lastModified() > age) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }
}
