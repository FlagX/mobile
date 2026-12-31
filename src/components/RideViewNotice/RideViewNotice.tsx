import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, textSizes } from '../../theme';
import { useScreenLayout } from '../../hooks';
import { RideViewNoticeProps } from './types';

const DISMISS_AFTER = 8000;

/**
 * One-line, self-dismissing in-ride notice. `notice` is a one-shot prop - the service sets it
 * once (`rideViewNotice` after a Street View start fallback;
 * `svCoverageNotice` on every no-imagery answer) and clears it on the next read, so its presence
 * (never any raw cause/status) is captured into local state here to survive that prop going back
 * to undefined on the very next page update.
 */
export const RideViewNotice = ({
    notice,
    message,
    hidden,
    prominent = false,
    dismissAfter = DISMISS_AFTER,
}: RideViewNoticeProps) => {
    const [visible, setVisible] = useState(false);
    const isCompact = useScreenLayout() === 'compact';

    useEffect(() => {
        if (!notice)
            return;

        setVisible(true);
        const to = setTimeout(() => setVisible(false), dismissAfter);
        return () => clearTimeout(to);
    }, [notice, dismissAfter]);

    if (!visible || hidden)
        return null;

    const prominentText = isCompact ? styles.prominentCompact : styles.prominent;

    return (
        <View style={[styles.container, prominent ? styles.aboveElevation : styles.upperEdge]} pointerEvents="box-none">
            <View style={[styles.toast, prominent && styles.toastProminent]}>
                <Text style={[styles.text, prominent && prominentText]}>{message}</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: 0,
        right: 0,
        alignItems: 'center',
        zIndex: 20,
    },
    upperEdge: {
        top: '4%',
    },
    // the elevation profile takes the lower 12% of the screen
    aboveElevation: {
        bottom: '14%',
    },
    toast: {
        backgroundColor: 'rgba(25,25,25,0.85)',
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.45)',
        borderRadius: 12,
        paddingHorizontal: 20,
        paddingVertical: 10,
        maxWidth: '90%',
    },
    text: {
        color: colors.text,
        fontSize: 16,
        textAlign: 'center',
    },
    // leaves the widgets on both sides of the screen visible
    toastProminent: {
        maxWidth: '58%',
    },
    prominent: {
        fontSize: textSizes.dialogTitle,
    },
    prominentCompact: {
        fontSize: textSizes.listEntry,
    },
});
