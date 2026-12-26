package com.incyclist.app

import android.app.Activity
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

/**
 * Shows the login page of a connected app (Strava, ...) inside Incyclist. Only for a TV without a
 * browser that apps can open: everywhere else the login belongs into a real browser, where the app
 * can't see what is typed.
 *
 * Finishes with the redirect URL in the result's data, or cancelled if the user leaves. Only https
 * pages are opened, the host is always visible, and nothing of the session is kept.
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
        clearSession()
        webView.loadUrl(url)
        webView.requestFocus()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            clearSession()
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

    // so that the next login starts clean and can use another account
    private fun clearSession() {
        CookieManager.getInstance().removeAllCookies(null)
        WebStorage.getInstance().deleteAllData()
        webView.clearCache(true)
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
    }
}
