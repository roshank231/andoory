package io.github.roshank231.doory;

import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TouchFeedback")
public class TouchFeedbackPlugin extends Plugin {
    @PluginMethod
    public void pulse(PluginCall call) {
        int effect = call.getBoolean("hold", false)
            ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.CLOCK_TICK;
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }
}
