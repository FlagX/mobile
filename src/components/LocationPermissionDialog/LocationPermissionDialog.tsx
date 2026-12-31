import React, { useMemo } from 'react'
import { StyleSheet, Text } from 'react-native'

import { colors, textSizes } from '../../theme'
import { ButtonProps } from '../ButtonBar/types'
import { Dialog } from '../Dialog'
import { LocationPermissionDialogProps } from './types'

/**
 * Up to Android 11, the system asks for the location when an app wants to search for Bluetooth
 * devices. Shown before that prompt, as it doesn't say why.
 */
export const LocationPermissionDialog = ({ onContinue, onNotNow }: LocationPermissionDialogProps) => {
    const buttons = useMemo<ButtonProps[]>(() => [
        { id: 'location-permission-not-now', label: 'Not now', primary: false, onClick: onNotNow },
        { id: 'location-permission-continue', label: 'Continue', primary: true, preferredFocus: true, onClick: onContinue },
    ], [onContinue, onNotNow])

    return (
        <Dialog title="Find your trainer" variant="info" buttons={buttons} onOutsideClick={onNotNow}>
            <Text style={styles.text}>
                {"To find Bluetooth devices, this Android version requires the Location permission. Incyclist doesn't use or store your position."}
            </Text>
        </Dialog>
    )
}

const styles = StyleSheet.create({
    text: {
        color: colors.text,
        fontSize: textSizes.normalText,
        padding: 16,
        maxWidth: 440,
    },
})
