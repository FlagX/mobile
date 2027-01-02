import React, { useRef } from 'react'
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native'
import { isTV } from '../../bindings/appInfo/channel'
import { colors } from '../../theme'
import { ButtonBarProps, ButtonProps } from './types'
import { useLogging, useScreenLayout } from '../../hooks'
import { commitPendingInput } from '../../utils/pendingInput'

// Compact mode's ~34px visible button is under the 48dp touch-target guideline, but its small
// footprint is intentional (saves vertical space in landscape on phones as short as ~320px tall)
// - expand the tappable region via hitSlop instead of growing the button: 8 above and below takes
// it to ~50. That stays inside the bar's 12px vertical margin. Horizontal slop must stay under
// btnCompact's 8px marginHorizontal (styles.btn) so adjacent buttons' hit-slop regions can't
// overlap and turn near-misses into taps on the wrong button.
const COMPACT_HIT_SLOP = { top: 8, bottom: 8, left: 6, right: 6 }

export const Button = ({ id,label, primary,attention, disabled, needsValidInput, onClick, preferredFocus, focusable, nextFocusDown }:ButtonProps) => {
    const {logEvent} = useLogging('Incyclist')
    const layout  = useScreenLayout()
    const isCompact = layout === 'compact'

    const refOnClick = useRef(onClick)
    refOnClick.current = onClick

    const onPress=()=> {
        logEvent( {message:'button clicked', button:label??id, eventSource:'user'  })
        // a number that is still being edited is taken over first. The handler may use it from the
        // state, so it has to be the one of the next render
        const input = commitPendingInput()
        if (input === 'invalid' && needsValidInput)
            return
        if (input === 'none')
            onClick()
        else
            setTimeout(() => refOnClick.current(), 0)
    }

    let bgStyle = primary ? styles.primary : styles.secondary
    if (attention) bgStyle = styles.attention

    return (
        <TouchableOpacity onPress={onPress}
            disabled={disabled}
            focusable={focusable}
            // accessible alone already makes a view focusable on Android
            accessible={focusable}
            // Android applies it as requestFocus() (ReactViewManager); only on a TV, as it also
            // makes the view focusable in touch mode, where a first tap would only focus it
            hasTVPreferredFocus={isTV() && !!preferredFocus}
            nextFocusDown={nextFocusDown}
            hitSlop={isCompact ? COMPACT_HIT_SLOP : undefined}
            style={[styles.btn, bgStyle, isCompact && styles.btnCompact, disabled && styles.btnDisabled]}>
            <Text style={[ (primary||attention) ? styles.textPrimary : styles.textSecondary, isCompact && styles.textCompact, disabled && styles.textDisabled]}>
                {label}
            </Text>
        </TouchableOpacity>
    )
}


export const ButtonBar = ( {buttons}: ButtonBarProps) => {

    return (
        <View style={styles.bar}>
            {buttons.map( (props:ButtonProps) => <Button key = {props.id ?? props.label} {...props} />)}
            
        </View>
    )
}


const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginVertical: 12,
    },
    btn: {
        // the bar stretches a button without a border to the height of one with a border
        justifyContent: 'center',
        paddingHorizontal: 32,
        paddingVertical: 16,
        marginHorizontal: 8,
        borderRadius: 8,
    },
    primary: {
        backgroundColor: colors.buttonPrimary,
    },
    attention: {
        color: '#fff',
        backgroundColor: colors.error,
    },
    secondary: {
        borderWidth:2,
        backgroundColor: colors.buttonSecondary,
        borderColor: colors.buttonPrimary,
    },
    textPrimary: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '700',
    },
    textSecondary: {
        color: colors.buttonPrimary,
        fontSize: 18,
        fontWeight: '700',
    },

    textCompact: {
       fontSize: 14,
    },
    btnCompact: {
        paddingVertical: 8,
        paddingHorizontal: 16,
    },
    btnDisabled: {
        opacity: 0.5,
    },
    textDisabled: {
        color: colors.disabled,
    },

})
