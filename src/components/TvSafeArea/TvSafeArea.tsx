import React, { PropsWithChildren } from 'react';
import { isTV } from '../../bindings/appInfo/channel';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { TV_INSETS } from '../../utils/tvInsets';

/**
 * On a TV, reports a margin as the safe area, so everything that keeps clear of a phone's notch
 * keeps clear of the TV's edges as well. Phones and tablets keep the insets of the device.
 */
export const TvSafeArea = ({ children }: PropsWithChildren) =>
    isTV() ? (
        <SafeAreaInsetsContext.Provider value={TV_INSETS}>{children}</SafeAreaInsetsContext.Provider>
    ) : (
        <>{children}</>
    );
