import React, { useCallback } from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { SwipeLockChipProps } from './types';
import { getChipLabel } from './utils';
import { hasRemoteKeys } from '../../bindings/remoteKeys';
import { colors, textSizes } from '../../theme';
import { useLogging } from '../../hooks';

/**
 * Reminder that the ride swipes are locked, shown next to the menu button while locked.
 * Tapping it opens the Ride Menu, where the lock can be switched off.
 * Not shown on a TV: it has no swipes to lock.
 */
export const SwipeLockChip = ({ compact, detail, onPress }: SwipeLockChipProps) => {
    const { logEvent } = useLogging('SwipeLockChip');
    const label = getChipLabel(detail);

    const handlePress = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'swipe-lock-chip', eventSource: 'user' });
        onPress();
    }, [logEvent, onPress]);

    if (hasRemoteKeys()) {
        return null;
    }

    return (
        <Pressable
            onPress={handlePress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
        >
            <Text style={styles.icon}>🔒</Text>
            {!compact && <Text style={styles.text}>{label}</Text>}
        </Pressable>
    );
};

const styles = StyleSheet.create({
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 44,
        minWidth: 44,
        marginLeft: 8,
        paddingHorizontal: 10,
        justifyContent: 'center',
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.45)',
        backgroundColor: 'rgba(25,25,25,0.85)',
    },
    pressed: {
        backgroundColor: 'rgba(60,60,60,0.9)',
    },
    icon: {
        fontSize: textSizes.normalText,
    },
    text: {
        marginLeft: 6,
        color: colors.text,
        fontSize: textSizes.normalText,
    },
});
