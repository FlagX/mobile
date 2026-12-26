package com.incyclist.app

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import com.facebook.react.uimanager.DisplayMetricsHolder

/** Android TV, Google TV or Fire TV: the same check as React Native's Platform.isTV. */
fun isTv(context: Context): Boolean {
    val uiModeManager = context.getSystemService(Context.UI_MODE_SERVICE) as UiModeManager
    return uiModeManager.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION
}

/** How much larger than the TV's own density everything is drawn: a TV is read from across the room. */
private const val TV_SCALE = 1.2f

/**
 * On a TV, the same context with a higher density, so text, icons and spacing of all screens grow
 * together. TVs report 960x540dp, which leaves 800x450dp: still more height than a phone in landscape,
 * whose layout they use. Phones and tablets get the context back unchanged.
 */
fun withTvScale(base: Context): Context {
    if (!isTv(base)) return base
    val config = Configuration(base.resources.configuration)
    config.densityDpi = (config.densityDpi * TV_SCALE).toInt()
    config.screenWidthDp = (config.screenWidthDp / TV_SCALE).toInt()
    config.screenHeightDp = (config.screenHeightDp / TV_SCALE).toInt()
    config.smallestScreenWidthDp = (config.smallestScreenWidthDp / TV_SCALE).toInt()
    return base.createConfigurationContext(config)
}

/**
 * React Native reads the screen's density from the display itself, where [withTvScale] has no effect,
 * and converts all sizes with it. On a TV the app always fills the screen, so the window's metrics,
 * which are scaled, are right for both.
 */
fun applyTvScaleToReactNative(context: Context) {
    if (!isTv(context)) return
    DisplayMetricsHolder.initDisplayMetrics(context)
    DisplayMetricsHolder.setScreenDisplayMetrics(DisplayMetricsHolder.getWindowDisplayMetrics())
}
