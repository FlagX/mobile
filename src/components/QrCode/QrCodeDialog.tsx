import React, { useMemo } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { colors, textSizes } from '../../theme';
import { Dialog } from '../Dialog';
import { QrCode } from './QrCode';
import { QrCodeDialogProps } from './types';

// Leaves room for the header and the buttons of the dialog
const CODE_HEIGHT = 0.6;

/** Shows a link as a QR code, where it must not be opened (TV): the user opens it on the phone */
export const QrCodeDialog = ({ title, url, addressText, onClose }: QrCodeDialogProps) => {
    const { height } = useWindowDimensions();
    const buttons = useMemo(() => [{ label: 'Close', primary: true, onClick: onClose }], [onClose]);

    return (
        <Dialog title={title} variant="full" visible={true} onOutsideClick={onClose} buttons={buttons}>
            <View style={styles.container}>
                {/* not accessible: that would make it a focus stop of the remote, and the address is next to it */}
                <QrCode value={url} size={Math.round(height * CODE_HEIGHT)} />
                <View style={styles.texts}>
                    <Text style={styles.hint}>Scan this code with your phone or tablet</Text>
                    <Text style={styles.address}>{addressText ?? url}</Text>
                </View>
            </View>
        </Dialog>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 32,
        paddingHorizontal: 16,
    },
    texts: {
        flex: 1,
        maxWidth: 360,
        gap: 12,
    },
    hint: {
        color: colors.text,
        fontSize: textSizes.listEntry,
        fontWeight: '700',
    },
    address: {
        color: colors.text,
        fontSize: textSizes.normalText,
    },
});
