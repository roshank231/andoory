package io.github.roshank231.doory;

import android.os.Bundle;
import android.view.ViewTreeObserver;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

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
        super.onCreate(savedInstanceState);
        getBridge().getWebView().getViewTreeObserver().addOnGlobalLayoutListener(keyboardListener);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().triggerWindowJSEvent("doory:android-back");
            }
        });
    }

    @Override
    public void onDestroy() {
        getBridge().getWebView().getViewTreeObserver().removeOnGlobalLayoutListener(keyboardListener);
        super.onDestroy();
    }
}
