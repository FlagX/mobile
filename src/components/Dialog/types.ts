import { DimensionValue, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { ButtonProps } from '../ButtonBar/types';

export type DialogVariant = 'info' | 'details' | 'full'; // default: 'informational'

export interface DialogProps {
    title: string;
    variant?: DialogVariant;
    minWidth?: DimensionValue;
    minHeight?: DimensionValue;
    height?: number;
    width?: number;
    onOutsideClick?: () => void;
    /** What Back does on a TV, for a dialog that a tap outside must not close. Without it, Back does
     *  the same as a tap outside; on a phone it always does. */
    onBack?: () => void;
    visible?: boolean;
    buttons?: ButtonProps[];
    style?: StyleProp<ViewStyle>;
    nested?: boolean;
    titleStyle?: StyleProp<TextStyle>;
    slideFrom?: 'left'; // only applies to variant='full'
    /**
     * When false, Dialog renders `children` in a plain View instead of wrapping them in its
     * own ScrollView. Use this when `children` already manage their own internal scrolling
     * (e.g. a scrollable list with a fixed footer below it) - nesting that inside Dialog's
     * ScrollView leaves the inner scroll area's height undefined (a ScrollView lets its content
     * overflow rather than constraining it, so a `height: '100%'` child has no definite parent
     * size to resolve against) and causes RN's gesture responder to fight over the scroll
     * gesture between the two nested ScrollViews. Defaults to true to preserve existing
     * behaviour for all other Dialog consumers.
     */
    scrollable?: boolean;
    /**
     * A short line on the footer's line, left of the buttons - e.g. how many more items wait for
     * the action the primary button takes. Only shown together with `buttons`.
     */
    footerNote?: string;
}