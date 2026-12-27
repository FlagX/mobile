package com.incyclist.app

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration

/** Android TV, Google TV or Fire TV: the same check as React Native's Platform.isTV. */
fun isTv(context: Context): Boolean {
    val uiModeManager = context.getSystemService(Context.UI_MODE_SERVICE) as UiModeManager
    return uiModeManager.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION
}
