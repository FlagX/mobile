# R8 keep rules for release and dev builds.
#
# UI bundle updates: a JS bundle is delivered separately from the app, and R8 cannot see which
# native code JavaScript calls. Everything JavaScript can reach has to be kept, even if the current
# bundle does not use it - a later bundle might, and it runs on app versions that are already
# installed. "Nothing in src/ calls it" is therefore no reason to remove a rule.
#
# React Native brings the rules for native modules (all members), @ReactProp setters and
# @DoNotStrip. This file only adds what the libraries do not declare themselves.

# Readable line numbers once a stack trace is translated with mapping.txt
-keepattributes SourceFile,LineNumberTable

# Exception names reach JavaScript and our logs as text (e.g. errorException and cause.name of
# react-native-video). Keep them the same in every app version.
-keepnames class * extends java.lang.Throwable

# react-native-zeroconf: AppleDNSSD is created with Class.forName, and the native library
# accesses fields and callbacks by name.
-keep class com.github.druk.dnssd.** { *; }

# react-native-inappbrowser-reborn: EventBus finds @Subscribe methods by reflection, and the
# toolbar colours are set with getDeclaredMethod on the builder.
-keepclassmembers class * {
    @org.greenrobot.eventbus.Subscribe <methods>;
}
-keep enum org.greenrobot.eventbus.ThreadMode { *; }
-keepclassmembers class androidx.browser.customtabs.CustomTabsIntent$Builder {
    public *** set*(int);
}

# react-native-background-downloader: Gson stores these with their Java field names. The stored
# data survives an app update, so the names must not change either.
-keep class com.eko.RNBGDTaskConfig { *; }
-keep class com.eko.RNBGDUploadTaskConfig { *; }
-keep class com.eko.utils.StorageManager$PausedDownloadInfoData { *; }
-keep class * extends com.google.gson.reflect.TypeToken

# react-native-device-info: optional services are looked up by reflection.
-keep class com.google.android.gms.common.GoogleApiAvailability {
    public static *** getInstance();
    public int isGooglePlayServicesAvailable(android.content.Context);
}
-keep class com.android.installreferrer.api.** { *; }

# DpadNavigation finds these views by their class name (see findNotNavigable)
-keepnames class androidx.media3.ui.PlayerView
-keepnames class **MapView
