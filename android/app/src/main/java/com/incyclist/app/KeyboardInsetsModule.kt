package com.incyclist.app

import android.view.View
import android.view.ViewTreeObserver
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.PixelUtil

/**
 * KeyboardInsetsModule - tells JS whenever the height of the on-screen keyboard changes.
 *
 * React Native's own `keyboardDidShow` (ReactRootView.checkForKeyboardEvents) is only sent when
 * the keyboard becomes visible on Android 11+, with the height it has at that moment. A keyboard
 * that changes its height while it is shown - Gboard adds a row of digits for password fields -
 * is not reported again, so a dialog that moves a text field above the keyboard (useKeyboardPan)
 * would leave the field partly behind it.
 *
 * React Native also subtracts the system bars from the keyboard's height. While the keyboard is
 * shown, Android shows the navigation bar even in this app's full-screen mode, but every Dialog
 * draws under it (navigationBarTranslucent), so for a Dialog the keyboard's top is the full height
 * of the screen minus the full IME inset. That is what is reported here: the IME inset of the
 * activity's window, read there as React Native does, as the focused field's Dialog is a separate
 * window.
 *
 * Emits `keyboardHeightDidChange` with `{ height }` in dp (0 when the keyboard is hidden) while
 * observed. [startObserving]/[stopObserving] are counted, as every mounted Dialog observes.
 *
 * Deliberately a plain ReactContextBaseJavaModule, read from JS as NativeModules.KeyboardInsets
 * like ExitReason. A JS-only hot update can reach a binary built before this module existed; JS
 * then falls back to React Native's keyboard events alone.
 */
@ReactModule(name = KeyboardInsetsModule.NAME)
class KeyboardInsetsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var observers = 0
    private var observedView: View? = null
    private var lastHeight = -1

    private val layoutListener = ViewTreeObserver.OnGlobalLayoutListener { checkHeight() }

    override fun getName(): String = NAME

    @ReactMethod
    fun startObserving() {
        UiThreadUtil.runOnUiThread {
            observers++
            if (observedView == null) attach()
        }
    }

    @ReactMethod
    fun stopObserving() {
        UiThreadUtil.runOnUiThread {
            observers = maxOf(0, observers - 1)
            if (observers == 0) detach()
        }
    }

    // Required by NativeEventEmitter on the JS side
    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) = Unit

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) = Unit

    override fun invalidate() {
        UiThreadUtil.runOnUiThread { detach() }
        super.invalidate()
    }

    private fun attach() {
        val view = reactApplicationContext.currentActivity?.window?.decorView ?: return
        view.viewTreeObserver.addOnGlobalLayoutListener(layoutListener)
        observedView = view
        lastHeight = -1
        checkHeight()
    }

    private fun detach() {
        observedView?.viewTreeObserver?.removeOnGlobalLayoutListener(layoutListener)
        observedView = null
    }

    private fun checkHeight() {
        val view = observedView ?: return
        val insets = ViewCompat.getRootWindowInsets(view) ?: return

        val height = if (insets.isVisible(WindowInsetsCompat.Type.ime()))
            insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
        else 0
        if (height == lastHeight) return
        lastHeight = height

        if (!reactApplicationContext.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply { putDouble("height", PixelUtil.toDIPFromPixel(height.toFloat()).toDouble()) }
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(EVENT, params)
    }

    companion object {
        const val NAME = "KeyboardInsets"
        const val EVENT = "keyboardHeightDidChange"
    }
}
