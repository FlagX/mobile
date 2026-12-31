import React, { useCallback } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { colors, textSizes } from '../../theme'
import { BluetoothIssueNoticeProps } from './types'

const HIT_SLOP = { top: 14, bottom: 14, left: 8, right: 8 }

/** Why Bluetooth devices are missing in a list, and the link that solves it, exactly as the page service gives them. */
export const BluetoothIssueNotice = ({ issue, onAction }: BluetoothIssueNoticeProps) => {
    const { shortText, link, action } = issue

    const onPress = useCallback(() => {
        if (action)
            onAction?.(action)
    }, [action, onAction])

    return (
        <View style={styles.container}>
            <Text style={styles.text}>{shortText}</Text>
            {link && action && onAction && (
                <Pressable accessibilityRole="link" accessibilityLabel={link} hitSlop={HIT_SLOP} onPress={onPress}>
                    <Text style={styles.link}>{link}</Text>
                </Pressable>
            )}
        </View>
    )
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: 8,
        paddingVertical: 8,
    },
    text: {
        color: colors.text,
        fontSize: textSizes.smallText,
        flexShrink: 1,
    },
    link: {
        color: colors.link,
        fontSize: textSizes.smallText,
        textDecorationLine: 'underline',
    },
})
