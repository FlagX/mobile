package com.incyclist.app

import android.os.Bundle // Required for onCreate
import android.content.Context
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
     * The remote control support (DpadNavigation, RemoteKeysModule) is only active there, so phones and
     * tablets keep Android's own focus and key handling, also with a keyboard attached.
     */
    private val isTv: Boolean by lazy { isTv(this) }

    /** React Native takes the density from both the application and the activity: scale them alike. */
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(withTvScale(newBase))
    }

    /**
     * Required by react-native-screens to properly handle Fragment states.
     */
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(null)
        applyTvScaleToReactNative(applicationContext) // creating its root view has reset it
        if (isTv) {
            DpadNavigation(this).attach()
            WebLoginActivity.clearInterruptedSession(applicationContext)
        }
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
        applyTvScaleToReactNative(applicationContext) // React Native has just read them again
        val intent = Intent("onConfigurationChanged")
        intent.putExtra("newConfig", newConfig)
        this.sendBroadcast(intent)
    }      
}
