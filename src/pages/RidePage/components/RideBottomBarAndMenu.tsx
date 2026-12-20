import React from 'react';
import { View, ViewStyle, StyleProp, StyleSheet } from 'react-native';
import { IObserver, RouteApiDetail } from 'incyclist-services';
import { ElevationGraph, RideMenu, Button, SwipeLockChip } from '../../../components';
import type { AvatarConfig } from '../../../components/ElevationGraph/types';

const RideMenuButton = React.memo(({ onPress }: { onPress: () => void }) => (
    <Button id='menu' label='Menu' primary={true} onClick={onPress} />
));

interface RideBottomBarAndMenuProps {
    bottomBarStyle: ViewStyle;
    menuButtonContainerStyle: StyleProp<ViewStyle>;
    elevationFullStyle: StyleProp<ViewStyle>;
    routeData: RouteApiDetail | undefined;
    rideObserver: IObserver | null | undefined;
    lapMode: boolean | undefined;
    onMenuOpen: () => void;
    menuProps: { finished?: boolean } | null | undefined;
    onMenuClose: () => void;
    onCloseRidePage: () => void;
    /** The current rider's own avatar (already color-resolved) — matches the current-position
     *  marker to the "You" row shown elsewhere (e.g. the `prevRides` list) rather than rendering
     *  with default colors. `undefined` renders the existing default (unchanged behavior). */
    currentAvatar?: AvatarConfig;
    /** While `locked`, the lock chip is shown next to the menu button; tapping it opens the menu */
    swipeLock?: { locked: boolean; chipDetail?: string };
    /** phone layout: the lock chip is icon only */
    compact?: boolean;
    /** phone layout: the Ride Menu starts below the dashboard bar, which is drawn over the top of the screen */
    menuTopInset?: number;
}

/**
 * The "Menu button + full-route elevation" bottom bar, plus the RideMenu overlay it opens.
 * Extracted from `GPX/View.tsx`/`Video/View.tsx`, which had a byte-identical copy of both
 * (FIXES_BACKLOG.md item #63 - SonarCloud duplication).
 */
export const RideBottomBarAndMenu = ({
    bottomBarStyle,
    menuButtonContainerStyle,
    elevationFullStyle,
    routeData,
    rideObserver,
    lapMode,
    onMenuOpen,
    menuProps,
    onMenuClose,
    onCloseRidePage,
    currentAvatar,
    swipeLock,
    compact = false,
    menuTopInset,
}: RideBottomBarAndMenuProps) => (
    <>
        <View style={bottomBarStyle}>
            <View style={menuButtonContainerStyle}>
                <View style={styles.menuButtonRow}>
                    <RideMenuButton onPress={onMenuOpen} />
                    {swipeLock?.locked && (
                        <SwipeLockChip compact={compact} detail={swipeLock.chipDetail} onPress={onMenuOpen} />
                    )}
                </View>
            </View>
            <ElevationGraph
                routeData={routeData}
                observer={rideObserver ?? undefined}
                lapMode={lapMode}
                showLine={true}
                showColors={true}
                showXAxis={false}
                showYAxis={false}
                style={elevationFullStyle}
                currentAvatar={currentAvatar}
            />
        </View>

        {menuProps && (
            <RideMenu
                visible={true}
                finished={menuProps.finished}
                onClose={onMenuClose}
                onCloseRidePage={onCloseRidePage}
                topInset={menuTopInset}
            />
        )}
    </>
);

const styles = StyleSheet.create({
    menuButtonRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
