package com.incyclist.app

import android.app.UiModeManager
import android.os.Bundle // Required for onCreate
import android.content.Intent
import android.content.res.Configuration
import android.view.KeyEvent
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

    /**
     * Android TV, Google TV or Fire TV: the same check as React Native's Platform.isTV. The remote
     * control support (DpadNavigation, RemoteKeysModule) is only active there, so phones and
     * tablets keep Android's own focus and key handling, also with a keyboard attached.
     */
    private val isTv: Boolean by lazy {
        val uiModeManager = getSystemService(UI_MODE_SERVICE) as UiModeManager
        uiModeManager.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION
    }

    /**
     * Required by react-native-screens to properly handle Fragment states.
     */
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(null)
        if (isTv) DpadNavigation(this).attach()
    }

    /**
     * On a TV, passes the keys of the remote / D-pad to JS (RemoteKeysModule), which may consume the
     * direction keys while a screen uses them itself.
     */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (isTv && RemoteKeysModule.handleKeyEvent(event)) return true
        return super.dispatchKeyEvent(event)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUI()
    }

    private fun hideSystemUI() {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }
    
    /**
     * Returns the name of the main component registered from JavaScript. This is used to schedule
     * rendering of the component.
     */
    override fun getMainComponentName(): String = "Incyclist"

    /**
     * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
     * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
     */
    override fun createReactActivityDelegate(): ReactActivityDelegate =
        DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)


    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        val intent = Intent("onConfigurationChanged")
        intent.putExtra("newConfig", newConfig)
        this.sendBroadcast(intent)
    }      
}
