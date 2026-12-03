package org.studyloopkit.shell;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.io.File;
import java.util.Arrays;
import java.util.List;

/**
 * Study Loop Kit — the WebView's file chooser, with the camera's photo kept inside the app.
 *
 * Capacitor's own chooser writes the camera's full-size photo (with the camera's EXIF, GPS included when geotagging
 * is on) to the app's external Pictures/ folder and never deletes it: other apps with storage access (Android 7-10)
 * and a computer over USB could read the child's sheet there. Here a photo for <input type=file accept=image/*
 * capture> goes to cache/capture/ (private to the app, no permission needed), and the page asks for it to be deleted
 * as soon as its smaller copy is kept (SlkNativePlugin.cleanCaptures, app/ui/photos.js and app/ui/lan.js); whatever is
 * left (a cancelled photo, a closed app) is deleted when the app starts. Everything else is Capacitor's chooser.
 */
public class SlkChromeClient extends BridgeWebChromeClient {

    static final String DIR = "capture";

    private final Bridge bridge;
    private final ActivityResultLauncher<Intent> camera;
    private ValueCallback<Uri[]> pending = null;
    private File pendingFile = null;
    private Uri pendingUri = null;

    public SlkChromeClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
        this.camera = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            ValueCallback<Uri[]> cb = pending;
            File f = pendingFile;
            Uri uri = pendingUri;
            pending = null;
            pendingFile = null;
            pendingUri = null;
            if (cb == null) return;
            if (result.getResultCode() == Activity.RESULT_OK && f != null && f.length() > 0) {
                cb.onReceiveValue(new Uri[] { uri });
            } else {
                if (f != null) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
                cb.onReceiveValue(null);
            }
        });
    }

    static File dir(Context ctx) {
        return new File(ctx.getCacheDir(), DIR);
    }

    /** Deletes every photo the camera left for the page (start-up, and when the page has kept its smaller copy). */
    static int clean(Context ctx) {
        File[] files = dir(ctx).listFiles();
        int n = 0;
        if (files == null) return 0;
        for (File f : files) {
            if (f.isFile() && f.delete()) n++;
        }
        return n;
    }

    @Override
    public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
        List<String> types = Arrays.asList(params.getAcceptTypes());
        boolean photo = params.isCaptureEnabled() && (types.contains("image/*") || types.contains("image/jpeg"));
        if (!photo) return super.onShowFileChooser(webView, callback, params);
        Activity activity = bridge.getActivity();
        Intent take = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        if (take.resolveActivity(activity.getPackageManager()) == null) {
            return super.onShowFileChooser(webView, callback, params); // no camera app: the files
        }
        try {
            File d = dir(activity);
            if (!d.isDirectory() && !d.mkdirs()) throw new Exception("cache");
            File f = File.createTempFile("photo-", ".jpg", d);
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", f);
            take.putExtra(MediaStore.EXTRA_OUTPUT, uri);
            take.setClipData(ClipData.newRawUri("photo", uri));
            take.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (pending != null) pending.onReceiveValue(null);
            pending = callback;
            pendingFile = f;
            pendingUri = uri;
            camera.launch(take);
            return true;
        } catch (Exception e) {
            if (pending == callback) {
                pending = null;
                pendingFile = null;
                pendingUri = null;
            }
            return super.onShowFileChooser(webView, callback, params);
        }
    }
}
