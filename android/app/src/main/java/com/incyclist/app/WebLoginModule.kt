package com.incyclist.app

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule

/**
 * Opens WebLoginActivity and hands its result to JS, in the format of InAppBrowser.openAuth():
 * { type: 'success', url } or { type: 'cancel' }.
 */
@ReactModule(name = WebLoginModule.NAME)
class WebLoginModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var pending: Promise? = null

    init {
        reactContext.addActivityEventListener(object : BaseActivityEventListener() {
            override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
                if (requestCode != REQUEST_CODE) return
                val url = if (resultCode == Activity.RESULT_OK) data?.dataString else null
                val result = Arguments.createMap()
                result.putString("type", if (url == null) "cancel" else "success")
                if (url != null) result.putString("url", url)
                pending?.resolve(result)
                pending = null
            }
        })
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun open(url: String, redirectUri: String, promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null || pending != null) {
            promise.reject("web_login", if (activity == null) "no activity" else "a login is already open")
            return
        }
        pending = promise
        try {
            activity.startActivityForResult(
                Intent(activity, WebLoginActivity::class.java)
                    .putExtra(WebLoginActivity.EXTRA_URL, url)
                    .putExtra(WebLoginActivity.EXTRA_REDIRECT_URI, redirectUri),
                REQUEST_CODE
            )
        } catch (e: Throwable) {
            pending = null
            promise.reject("web_login", e)
        }
    }

    companion object {
        const val NAME = "WebLogin"
        private const val REQUEST_CODE = 7341
    }
}
