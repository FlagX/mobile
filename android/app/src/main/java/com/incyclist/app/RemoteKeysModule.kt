package com.incyclist.app

import android.view.KeyEvent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

/**
 * RemoteKeysModule - tells JS about the keys of a TV remote (Android TV, Google TV, Fire TV).
 * MainActivity passes it key events on a TV only.
 *
 * React Native on Android has no key events for views other than text fields: the D-pad only moves
 * the focus, and OK presses the focused view. Screens that use the keys themselves - the ride page,
 * where a remote replaces the swipe gestures - listen to `remoteKeyDown` with `{ key, repeatCount }`;
 * `key` is one of the values of [KEYS].
 *
 * While JS sets [setCaptureDirectionKeys], the four direction keys and OK are not passed on, so they
 * don't also move the focus or press the focused view. Only key events of the activity's own window reach [handleKeyEvent]
 * (MainActivity.dispatchKeyEvent), not those of a Modal, which has a window of its own - so the
 * keys always navigate inside a Modal.
 *
 * Deliberately a plain ReactContextBaseJavaModule, read from JS as NativeModules.RemoteKeys like
 * KeyboardInsets. A JS-only hot update can reach a binary built before this module existed; JS then
 * has no remote keys.
 */
@ReactModule(name = RemoteKeysModule.NAME)
class RemoteKeysModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    init {
        instance = WeakReference(this)
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun setCaptureDirectionKeys(enabled: Boolean) {
        captureDirectionKeys = enabled
    }

    // Required by NativeEventEmitter on the JS side
    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) = Unit

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) = Unit

    override fun invalidate() {
        captureDirectionKeys = false
        super.invalidate()
    }

    private fun emit(key: String, repeatCount: Int) {
        if (!reactApplicationContext.hasActiveReactInstance()) return
        val params = Arguments.createMap().apply {
            putString("key", key)
            putInt("repeatCount", repeatCount)
        }
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(EVENT, params)
    }

    companion object {
        const val NAME = "RemoteKeys"
        const val EVENT = "remoteKeyDown"

        @Volatile
        private var captureDirectionKeys = false
        private var instance: WeakReference<RemoteKeysModule>? = null

        private val KEYS = mapOf(
            KeyEvent.KEYCODE_DPAD_UP to "up",
            KeyEvent.KEYCODE_DPAD_DOWN to "down",
            KeyEvent.KEYCODE_DPAD_LEFT to "left",
            KeyEvent.KEYCODE_DPAD_RIGHT to "right",
            KeyEvent.KEYCODE_DPAD_CENTER to "select",
            KeyEvent.KEYCODE_ENTER to "select",
            KeyEvent.KEYCODE_MENU to "menu",
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE to "playPause",
            KeyEvent.KEYCODE_MEDIA_PLAY to "play",
            KeyEvent.KEYCODE_MEDIA_PAUSE to "pause",
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD to "fastForward",
            KeyEvent.KEYCODE_MEDIA_REWIND to "rewind",
        )

        // The app has no media session of its own: passed on, the media keys reached the session
        // of another app (on Fire TV, Amazon's), which could start or stop its playback. They
        // are kept while the app is in front; the ride page uses them.
        private val MEDIA_KEYS = setOf(
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE,
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD,
            KeyEvent.KEYCODE_MEDIA_REWIND,
        )

        private val CAPTURED_KEYS = setOf(
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_DPAD_DOWN,
            KeyEvent.KEYCODE_DPAD_LEFT,
            KeyEvent.KEYCODE_DPAD_RIGHT,
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER,
        )

        /**
         * Called by MainActivity.dispatchKeyEvent for the key events of the activity's window.
         * @return true if the event is consumed and must not be passed on
         */
        fun handleKeyEvent(event: KeyEvent): Boolean {
            val key = KEYS[event.keyCode] ?: return false
            val module = instance?.get() ?: return false

            if (event.action == KeyEvent.ACTION_DOWN) module.emit(key, event.repeatCount)
            return event.keyCode in MEDIA_KEYS || (captureDirectionKeys && event.keyCode in CAPTURED_KEYS)
        }
    }
}
