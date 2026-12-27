package com.incyclist.app

import android.content.Intent
import android.net.Uri
import android.util.Log
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.module.annotations.ReactModule

/**
 * NativeCapabilitiesModule - tells the JS layer which capabilities THIS native binary carries.
 *
 * JS arrives by hot update on arbitrarily old binaries, so it asks instead of guessing from a
 * version number; a binary without this module reports nothing and the feature stays off.
 * Exposed as constants so JS can read them synchronously: NativeModules.NativeCapabilities.capabilities.
 *
 * - "local-link": the control connection and discovery are possible (the build carries the
 *   inert pair host; raw TCP needs no further configuration).
 * - "local-link-media": the native loopback pipe (LoopbackPipeModule) is registered. Reported only
 *   when LoopbackPipePackage created its module. The media player reaches the pipe over cleartext
 *   HTTP on 127.0.0.1, which release builds only permit through
 *   res/xml/network_security_config.xml (referenced from the manifest); a binary must carry that
 *   configuration together with the module, so the capability is reported only by builds that
 *   ship both.
 *
 * NativeCapabilities.unavailable lists what this DEVICE lacks: "file-picker", "folder-picker",
 * "web-browser". Only filled on a TV, as phones and tablets have all of them. An older binary
 * reports nothing, so JS keeps offering the feature.
 */
@ReactModule(name = NativeCapabilitiesModule.NAME)
class NativeCapabilitiesModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    // Never throws into the bridge: on any failure the binary reports no capability.
    override fun getConstants(): MutableMap<String, Any> =
        try {
            val capabilities = mutableListOf("local-link")
            // only when the loopback pipe module is really registered in this binary
            if (LoopbackPipePackage.registered) capabilities.add("local-link-media")
            hashMapOf<String, Any>("capabilities" to capabilities, "unavailable" to findUnavailable())
        } catch (e: Throwable) {
            Log.e(NAME, "getConstants failed", e)
            hashMapOf<String, Any>("capabilities" to emptyList<String>())
        }

    private fun findUnavailable(): List<String> =
        try {
            if (!isTv(reactApplicationContext)) emptyList()
            else listOf(
                "file-picker" to Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),
                "folder-picker" to Intent(Intent.ACTION_OPEN_DOCUMENT_TREE),
                "web-browser" to Intent(Intent.ACTION_VIEW, Uri.parse("https://incyclist.com")).addCategory(Intent.CATEGORY_BROWSABLE)
            ).filterNot { (_, intent) -> isHandled(intent) }.map { (name, _) -> name }
        } catch (e: Throwable) {
            Log.e(NAME, "findUnavailable failed", e)
            emptyList()
        }

    // Android TV answers intents it has no app for with a stub that only shows a message
    private fun isHandled(intent: Intent): Boolean =
        reactApplicationContext.packageManager.queryIntentActivities(intent, 0)
            .any { it.activityInfo.packageName != TV_STUBS_PACKAGE }

    companion object {
        const val NAME = "NativeCapabilities"
        private const val TV_STUBS_PACKAGE = "com.google.android.tv.frameworkpackagestubs"
    }
}
