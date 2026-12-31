import React, { useMemo } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { Dialog } from '../Dialog';
import { BleInterfaceSettingsViewProps } from './types';
import { colors } from '../../theme/colors';
import { textSizes } from '../../theme/textSizes';
import { ButtonProps } from '../ButtonBar/types';

// three buttons side by side on a small phone
const MIN_WIDTH = 380;

/** Whether Bluetooth works, or the page service's one reason why it doesn't, with the button that solves it. */
export const BleInterfaceSettingsView = ({ enabled, bluetoothIssue, onClose, onDisable, onAction }: BleInterfaceSettingsViewProps) => {
    const { width, height } = useWindowDimensions();

    const containerStyle = {
        width: Math.max(MIN_WIDTH, 0.5 * width),
        minHeight: Math.max(50, 0.3 * height),
        maxHeight: 0.9 * height,
    };

    // on a TV, start on the button that solves the issue: the text has nothing to focus
    const buttons = useMemo<ButtonProps[]>(() => {
        const { link, action } = bluetoothIssue ?? {};
        const solve: ButtonProps[] = link && action ? [{ label: link, primary: true, preferredFocus: true, onClick: () => onAction(action) }] : [];
        const disable: ButtonProps[] = enabled ? [{ label: 'Disable', primary: false, onClick: onDisable }] : [];
        return [{ label: 'Close', primary: solve.length === 0, preferredFocus: solve.length === 0, onClick: onClose }, ...disable, ...solve];
    }, [bluetoothIssue, enabled, onAction, onClose, onDisable]);

    return (
        <Dialog
            title="Bluetooth Settings"
            height={Math.min(height - 100, 400)}
            onOutsideClick={onClose}
            buttons={buttons}
        >
            <View style={[styles.container, containerStyle]}>
                <Text style={styles.text}>{bluetoothIssue?.text ?? 'Bluetooth is active'}</Text>
            </View>
        </Dialog>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 16,
        justifyContent: 'center',
    },
    text: {
        fontSize: textSizes.normalText,
        color: colors.text,
        textAlign: 'center',
    },
});
