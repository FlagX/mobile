package com.incyclist.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * Shows the login page of a connected app (Strava, ...) inside Incyclist. Only for a TV without a
 * browser that apps can open: everywhere else the login belongs into a real browser, where the app
 * can't see what is typed.
 *
 * Finishes with the redirect URL in the result's data, or cancelled if the user leaves. Only https
 * pages are opened, the host is always visible, and nothing of the session is kept: it is cleared when the
 * page closes, or on the next start of the app if the app was ended before that (clearInterruptedSession).
 */
class WebLoginActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var hostLabel: TextView
    private var redirectUri = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val url = intent.getStringExtra(EXTRA_URL)
        redirectUri = intent.getStringExtra(EXTRA_REDIRECT_URI).orEmpty()
        if (url == null || !isHttps(url) || redirectUri.isEmpty()) {
            finish()
            return
        }

        try {
            createViews()
        } catch (e: Throwable) {
            // no usable WebView on this device
            Log.e(TAG, "createViews failed", e)
            finish()
            return
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
        markSessionOpen(this)
        webView.clearCache(true)
        webView.requestFocus()
        // the cookies are removed in the background: the page must not load with those of an earlier login
        clearCookiesAndStorage {
            if (!isFinishing && !isDestroyed) webView.loadUrl(url)
        }
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.clearCache(true)
            endSession(applicationContext)
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun createViews() {
        hostLabel = TextView(this).apply {
            setBackgroundColor(Color.BLACK)
            setTextColor(Color.WHITE)
            textSize = 14f
            setPadding(32, 12, 32, 12)
        }
        webView = WebView(this).apply {
            // has to come before anything else is done with the WebView
            if (hasOwnProfile()) WebViewCompat.setProfile(this, PROFILE)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = LoginClient()
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(hostLabel, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(webView, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(root)
    }

    private fun isHttps(url: String) = url.startsWith("https://", ignoreCase = true)

    private fun isRedirect(url: String) =
        url == redirectUri || url.startsWith("$redirectUri?") || url.startsWith("$redirectUri#")

    private inner class LoginClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            if (request.isForMainFrame && isRedirect(url)) {
                setResult(Activity.RESULT_OK, Intent().setData(request.url))
                finish()
                return true
            }
            // app links and http pages are not followed
            return !isHttps(url)
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
            hostLabel.text = android.net.Uri.parse(url).host.orEmpty()
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            Log.w(TAG, "render process gone, crashed: ${detail.didCrash()}")
            finish()
            return true
        }
    }

    companion object {
        const val EXTRA_URL = "url"
        const val EXTRA_REDIRECT_URI = "redirectUri"
        private const val TAG = "WebLogin"
        private const val PREFS = "web_login"
        private const val SESSION_OPEN = "session_open"
        private const val PROFILE = "web_login"

        /** Clears what a login left behind if the app was ended while its page was open. */
        fun clearInterruptedSession(context: Context) {
            // without one, the WebView isn't loaded: that would slow down every start
            if (!prefs(context).getBoolean(SESSION_OPEN, false)) return
            try {
                endSession(context)
            } catch (e: Throwable) {
                // no usable WebView, e.g. while it is updated: must not keep the app from starting.
                // The session stays marked as open, so the next start tries again.
                Log.w(TAG, "clearing the interrupted session failed", e)
            }
        }

        private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        // written at once: the app may be ended at any time from here on
        private fun markSessionOpen(context: Context) {
            prefs(context).edit().putBoolean(SESSION_OPEN, true).commit()
        }

        private fun endSession(context: Context) {
            clearCookiesAndStorage { prefs(context).edit().remove(SESSION_OPEN).apply() }
        }

        // The login has cookies and storage of its own, apart from the app's: React Native's requests use
        // the default CookieManager as well. An old WebView can't separate them: there, all cookies are cleared.
        private fun hasOwnProfile() = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)

        // so that the next login starts clean and can use another account
        private fun clearCookiesAndStorage(onCleared: () -> Unit = {}) {
            val profile = if (hasOwnProfile()) ProfileStore.getInstance().getOrCreateProfile(PROFILE) else null
            (profile?.webStorage ?: WebStorage.getInstance()).deleteAllData()
            val cookies = profile?.cookieManager ?: CookieManager.getInstance()
            cookies.removeAllCookies {
                cookies.flush()
                onCleared()
            }
        }
    }
}
