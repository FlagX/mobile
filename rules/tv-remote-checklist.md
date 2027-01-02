---
name: TV Remote Checklist
description: Manual check of the TV remote after a React Native update or a change to DpadNavigation.kt.
---

# TV Remote Checklist

`DpadNavigation.kt` builds on how React Native lays out and focuses its views, so an update can break
it without an error. Check it on a TV (Android TV, Google TV or Fire TV), with the remote only:

- after a React Native, `react-native-video` or map library update
- after a change to `DpadNavigation.kt` or `FocusTarget.kt`
- after changing `proguard-rules.pro` (with a dev or release build: R8 shrinks both, but not a debug build)

Which view a key moves to is unit tested: `cd android && ./gradlew :app:testDebugUnitTest`

At every step exactly one element shows the white focus ring.

| # | Do | Expect |
|---|---|---|
| 1 | Start the app, move around on Devices | Every tile and button can be reached |
| 2 | LEFT / RIGHT in the top bar | Every page can be reached |
| 3 | Routes: DOWN 12 times, then UP 12 times | One row per press, the list scrolls both ways; from the first row UP leads to the filter bar, then to the top bar |
| 4 | Open a route, then Back | All fields and buttons can be reached; Back closes the dialog, and the ring is on the page again |
| 5 | Settings > Apps, open one app, DOWN | "Close" can be reached |
| 6 | A text field: move in, OK, type, Back | The keyboard opens and closes, the field keeps the ring, the arrow keys leave it |
| 7 | Start a video ride and one with a map | The ring never gets stuck on the video or the map |
