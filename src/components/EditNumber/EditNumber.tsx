import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { textSizes } from '../../theme/textSizes';
import { EditNumberProps } from './types';
import { CHAR_WIDTH_MULTIPLIER } from '../../utils/ui'; // Import shared constant
import { useLogging } from '../../hooks';
import { editTextInPlace, numberKeyboardType } from '../../utils/keyboard';
import { normalizeNumberInput } from '../../utils/numberInput';
import { clearPendingInput, setPendingInput } from '../../utils/pendingInput';

const LABEL_MARGIN = 8;

// `value`, `min` and `max` are typed as optional numbers, but callers routinely pass an explicit
// null for "not known" - a route distance, for instance, is null until the route's points have
// been loaded. Both spellings of absent have to read the same way here.
const isSet = (v?: number): v is number => v !== undefined && v !== null;

export const EditNumber = ({
    label,
    value,
    labelWidth = 100,
    min,
    max,
    digits = 0,
    allowEmpty = false,
    unit,
    disabled = false,
    onValueChange,
    length, // Added length prop
}: EditNumberProps) => {
    const formatValue = useCallback(
        (val?: number) => {
            if (!isSet(val)) return '';
            return val.toFixed(digits);
        },
        [digits]
    );

    const [internalValue, setInternalValue] = useState(formatValue(value));
    const [error, setError] = useState<string | null>(null);
    const refLastCommitted = useRef(value);
    const {logEvent} = useLogging('Incyclist')

    useEffect(() => {
        setInternalValue(formatValue(value));
        refLastCommitted.current = value;
    }, [value, formatValue]);

    /** @returns false if the value is refused, the error is shown then */
    const handleCommit = useCallback((): boolean => {
        setError(null);
        if (internalValue === formatValue(refLastCommitted.current)) {
            return true;
        }


        if (internalValue === '') {
            if (allowEmpty) {
                refLastCommitted.current = undefined;
                onValueChange?.(undefined);
            } else {
                setInternalValue(formatValue(refLastCommitted.current));
            }
            return true;
        }

        // handleChangeText only lets a number into the field, so this is just a safeguard
        const numericValue = Number(internalValue);

        if (Number.isNaN(numericValue)) {
            return false;
        }

        if (isSet(min) && numericValue < min) {
            setError(`Minimum value is ${min}`);
            return false;
        }

        if (isSet(max) && numericValue > max) {
            setError(`Maximum value is ${max}`);
            return false;
        }

        refLastCommitted.current = numericValue;

        logEvent({message:'Number edited', field:label, value:numericValue, eventSource:'user'})
        onValueChange?.(numericValue);
        // Sync display to precision
        setInternalValue(formatValue(numericValue));
        return true;
    }, [internalValue, formatValue, min, max, logEvent, label, onValueChange, allowEmpty]);

    // While the field has the focus, a dialog's button takes over its value first (see Button)
    const refHandleCommit = useRef(handleCommit);
    refHandleCommit.current = handleCommit;
    const commitPending = useCallback(() => refHandleCommit.current(), []);
    useEffect(() => () => clearPendingInput(commitPending), [commitPending]);

    const handleFocus = useCallback(() => setPendingInput(commitPending), [commitPending]);
    const handleBlur = useCallback(() => {
        // a refused value stays pending: the dialog's buttons have to know about it
        if (handleCommit()) clearPendingInput(commitPending);
    }, [commitPending, handleCommit]);

    // A keystroke that leaves no number (e.g. a second decimal separator) is refused
    const handleChangeText = useCallback((text: string) => {
        const normalized = normalizeNumberInput(text);
        if (normalized !== null) setInternalValue(normalized);
    }, []);

    const deriveLength = useCallback((): number | undefined => {
        if (length !== undefined) return length;
        if (!isSet(min) && !isSet(max)) {
            if (!isSet(value)) return undefined;
            return value.toFixed(digits).length + 3;
        }
        const minStr = isSet(min) ? min.toString() : '';
        const maxStr = isSet(max) ? max.toString() : '';
        const longestLen = Math.max(minStr.length, maxStr.length);
        return longestLen + 3;
    }, [length, min, max, value, digits]);


    const labelStyle = { width: labelWidth };
    const errorStyle = { marginLeft: labelWidth + LABEL_MARGIN };

    const inputCalculatedLength = deriveLength();
    const inputWidthStyle = inputCalculatedLength !== undefined
        ? { width: inputCalculatedLength * CHAR_WIDTH_MULTIPLIER }
        : styles.inputFull; // Use flex: 1 if no length derived

    return (
        <View style={styles.container}>
            <View style={styles.row}>
                <Text style={[styles.label, labelStyle]}>{label}</Text>
                <TextInput
                    disableFullscreenUI={editTextInPlace()}
                    style={[
                        styles.input,
                        inputWidthStyle, // Apply dynamic width here
                        disabled && styles.disabledInput,
                        error !== null && styles.errorBorder,
                    ]}
                    value={internalValue}
                    onChangeText={handleChangeText}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                    onEndEditing={handleCommit}
                    keyboardType={numberKeyboardType(digits > 0)}
                    editable={!disabled}
                />
                {!!unit && <Text style={styles.unit}>{unit}</Text>}
            </View>
            {error && (
                <Text style={[styles.errorText, errorStyle]}>
                    {error}
                </Text>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginVertical: 8,
        width: '100%',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    label: {
        color: colors.text,
        fontSize: textSizes.normalText,
        marginRight: LABEL_MARGIN,
    },
    input: {
        color: colors.text,
        fontSize: textSizes.normalText,
        borderBottomWidth: 1,
        borderBottomColor: colors.listSeparator,
        paddingVertical: 4,
        paddingHorizontal: 4,
        textAlign: 'right'
    },
    inputFull: { // Style for full width when length is not specified
        flex: 1,
    },
    disabledInput: {
        color: colors.disabled,
        borderBottomColor: 'transparent',
    },
    unit: {
        color: colors.text,
        fontSize: textSizes.normalText,
        marginLeft: 8,
    },
    errorBorder: {
        borderBottomColor: colors.error,
    },
    errorText: {
        color: colors.error,
        fontSize: textSizes.smallText,
        marginTop: 4,
    },
});