package io.github.roshank231.doory;

import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private boolean keyboardVisible;
    private final ViewTreeObserver.OnGlobalLayoutListener keyboardListener = () -> {
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(getBridge().getWebView());
        if (insets == null) return;
        boolean visible = insets.isVisible(WindowInsetsCompat.Type.ime());
        if (keyboardVisible && !visible) getBridge().triggerWindowJSEvent("andoory:keyboard-dismissed");
        keyboardVisible = visible;
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(AndroidSavePlugin.class);
        registerPlugin(GifSettingsPlugin.class);
        registerPlugin(AndroidNavigationPlugin.class);
        registerPlugin(TouchFeedbackPlugin.class);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView webView, String url) {
                applyCutoutInsets(webView, ViewCompat.getRootWindowInsets(webView));
            }
        });
        super.onCreate(savedInstanceState);
        WindowCompat.enableEdgeToEdge(getWindow());
        configureFullScreenInsets();
        enterFullScreen();
        getBridge().getWebView().getViewTreeObserver().addOnGlobalLayoutListener(keyboardListener);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().triggerWindowJSEvent("doory:android-back");
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterFullScreen();
    }

    private void configureFullScreenInsets() {
        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (view, insets) -> {
            // Resize for the keyboard and let the web theme cover the full display.
            int keyboardBottom = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            view.setPadding(0, 0, 0, keyboardBottom);
            applyCutoutInsets(getBridge().getWebView(), insets);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(decor);
    }

    private void applyCutoutInsets(WebView webView, WindowInsetsCompat insets) {
        if (insets == null) return;
        Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
        float density = getResources().getDisplayMetrics().density;
        webView.evaluateJavascript(String.format(
            Locale.ROOT,
            """
                (() => {
                    const style = document.documentElement.style;
                    style.setProperty('--andoory-inset-top', '%fpx');
                    style.setProperty('--andoory-inset-right', '%fpx');
                    style.setProperty('--andoory-inset-bottom', '%fpx');
                    style.setProperty('--andoory-inset-left', '%fpx');
                })()
                """,
            cutout.top / density, cutout.right / density, cutout.bottom / density, cutout.left / density
        ), null);
    }

    private void enterFullScreen() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
    }

    @Override
    public void onDestroy() {
        getBridge().getWebView().getViewTreeObserver().removeOnGlobalLayoutListener(keyboardListener);
        super.onDestroy();
    }
}
