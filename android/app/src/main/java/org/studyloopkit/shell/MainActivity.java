package org.studyloopkit.shell;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/**
 * Study Loop Kit — the Android app: Capacitor's WebView on the study app, plus one local plugin (SlkNativePlugin) and
 * a file chooser that keeps the camera's photo inside the app (SlkChromeClient).
 *
 * The phone's back button is the page's back (the study app keeps one history entry while away from Home and
 * returns there; app/ui/screens.js). With no page history left, the app goes to the background instead of closing,
 * so a session in progress is never lost.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SlkNativePlugin.class);
        super.onCreate(savedInstanceState);
        // the camera's photo for the page stays inside the app (cache/capture/) and is deleted once the page kept
        // its smaller copy; whatever an earlier run left there goes now (SlkChromeClient)
        if (bridge != null && bridge.getWebView() != null) bridge.getWebView().setWebChromeClient(new SlkChromeClient(bridge));
        SlkChromeClient.clean(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge != null ? bridge.getWebView() : null;
                if (web != null && web.canGoBack()) {
                    web.goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }
}
