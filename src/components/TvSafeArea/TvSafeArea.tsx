import React, { PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/** Some TVs cut off the edges of the picture without reporting it. About 3% of the screen per side. */
export const TV_INSETS = { top: 12, bottom: 12, left: 24, right: 24 };

/**
 * On a TV, reports a margin as the safe area, so everything that keeps clear of a phone's notch
 * keeps clear of the TV's edges as well. Phones and tablets keep the insets of the device.
 */
export const TvSafeArea = ({ children }: PropsWithChildren) =>
    Platform.isTV ? (
        <SafeAreaInsetsContext.Provider value={TV_INSETS}>{children}</SafeAreaInsetsContext.Provider>
    ) : (
        <>{children}</>
    );
