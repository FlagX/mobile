import React, { PropsWithChildren, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { DialogProps, DialogVariant } from './types';
import { ButtonProps } from '../ButtonBar/types';
import LinearGradient from 'react-native-linear-gradient';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableWithoutFeedback,
    Platform,
    ScrollView,
    DimensionValue,
    TextStyle,
    StyleProp,
    TouchableOpacity,
    Animated,
    useWindowDimensions,
    Keyboard,
} from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ButtonBar } from '../ButtonBar';
import { colors, textSizes } from '../../theme';
import { useLogging, useUnmountEffect, useScreenLayout } from '../../hooks';
// Imported from its own file rather than the hooks barrel: many tests of dialog-hosting
// components replace '../../hooks' with a fixed set of mocks, and this hook needs none.
import { useKeyboardPan } from '../../hooks/render/useKeyboardPan';
import { EventLogger } from 'gd-eventlog';

// Conditional import - same pattern as DeviceEntry/RouteItemView/WorkoutItemView: a static
// import of react-native-gesture-handler crashes in Jest (no native RNGestureHandlerModule)
// and in Storybook/Vite. RN's Modal renders its subtree on a separate native surface, outside
// the app root's GestureHandlerRootView (see App.tsx), so any Swipeable/gesture-handler content
// rendered inside a Dialog needs its own nested root - falling back to a plain View keeps
// Dialog's own tests/Storybook usage working when the native module isn't available.
let GestureHandlerRootView: any = View;
try {
    if (Platform.OS !== 'web') {
        GestureHandlerRootView = require('react-native-gesture-handler').GestureHandlerRootView;
    }
} catch {
    GestureHandlerRootView = View;
}

interface DialogContentProps {
    title: string;
    titleStyle?: StyleProp<TextStyle>;
    scrollable: boolean;
    children: ReactNode;
    buttons?: ButtonProps[];
    /** Keys the footer's View so a change in the button set mounts a fresh subtree rather than
     *  inserting into a mounted one - see the FIXES_BACKLOG #52 comment on `buttonSignature`
     *  below for the RN Fabric defect this works around. */
    buttonSignature: string;
    footerNote?: string;
    styles: ReturnType<typeof getStyles>;
}

interface DialogFooterWithNoteProps {
    buttons: ButtonProps[];
    note: string;
    styles: ReturnType<typeof getStyles>;
}

// The note takes the left of the footer's line and an equal spacer the right, so the buttons stay
// centered just as they are without a note.
const DialogFooterWithNote = ({ buttons, note, styles }: DialogFooterWithNoteProps) => (
    <>
        <View style={styles.footerSide}>
            <Text style={styles.footerNote}>{note}</Text>
        </View>
        <ButtonBar buttons={buttons} />
        <View style={styles.footerSide} />
    </>
);

/**
 * Header + scrollable body + footer, shared by both the `'full'` variant's Modal and the
 * info/details variants' Modal - extracted from a byte-identical copy in both (FIXES_BACKLOG.md
 * item #63 - SonarCloud duplication; also resolves the paired cognitive-complexity smell on
 * `Dialog`, typescript:S3776, since the two branches no longer duplicate this much logic inline).
 */
const DialogContent = ({ title, titleStyle, scrollable, children, buttons, buttonSignature, footerNote, styles }: DialogContentProps) => (
    <>
        <View style={styles.header}>
            <Text
                style={[styles.title, titleStyle]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
            >
                {title}
            </Text>
        </View>

        {scrollable ? (
            <ScrollView
                style={styles.scrollArea}
                contentContainerStyle={styles.content}
                bounces={false}
            >
                {children}
            </ScrollView>
        ) : (
            <View style={styles.scrollArea}>
                <View testID="dialog-content" style={[styles.content, styles.contentBounded]}>
                    {children}
                </View>
            </View>
        )}

        {buttons?.length ? (
            <View key={buttonSignature} testID="dialog-footer" style={[styles.footer, footerNote ? styles.footerWithNote : undefined]}>
                {footerNote
                    ? <DialogFooterWithNote buttons={buttons} note={footerNote} styles={styles} />
                    : <ButtonBar buttons={buttons} />}
            </View>
        ) : <></>}
    </>
);

export const Dialog = ({
    title,
    titleStyle,
    style,
    width, height, minWidth, minHeight, variant,
    buttons,
    children,
    visible = true,
    nested = false,
    onOutsideClick,
    onBack,
    slideFrom,
    scrollable = true,
    footerNote,
}: PropsWithChildren<DialogProps>) => {

    const { logEvent } = useLogging('Incyclist');
    const refInitialized = useRef<boolean>(false);
    const layout = useScreenLayout();
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    // App is landscape-locked, so left/right (the notch) and bottom (home indicator) are the
    // edges that actually get obscured - not top. useSafeAreaInsets() already reports these
    // relative to the current rotation, so no extra per-rotation logic is needed here.
    const { left: safeAreaLeft, right: safeAreaRight } = useSafeAreaInsets();

    const [isModalActive, setIsModalActive] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);

    // Android and iOS draw the keyboard over the Modal without resizing or panning it (see
    // useKeyboardPan), so the dialog moves its content up itself when the keyboard would
    // otherwise cover the focused field. iOS uses `top`, as its LayoutAnimation moves layout.
    const keyboardPan = useKeyboardPan();
    const keyboardSpaceStyle = Platform.OS === 'ios'
        ? { top: -keyboardPan }
        : { transform: [{ translateY: -keyboardPan }] };

    // With the keyboard open, a tap beside the dialog is how one dismisses the keyboard - it must
    // not also close the dialog, as a value that is only saved when editing ends would be lost.
    const onOutsideTap = useCallback(() => {
        if (Keyboard.isVisible()) {
            Keyboard.dismiss();
            return;
        }
        onOutsideClick?.();
    }, [onOutsideClick]);

    const onRequestClose = (isTV() ? onBack : undefined) ?? onOutsideClick;

    const isCompact = layout === 'compact';
    const NAV_BAR_HEIGHT = 56;
    const stripHeight = NAV_BAR_HEIGHT;

    const defaultSlideFrom = 'left';
    const actualSlideFrom = variant === 'full' ? (slideFrom || defaultSlideFrom) : undefined;
    
    // Animation constants
    const initialPos = isCompact 
        ? -screenHeight 
        : (actualSlideFrom === 'left' ? -screenWidth : screenWidth);
    
    const animPos = useRef(new Animated.Value(initialPos)).current;

    useEffect(() => {
        if (variant !== 'full') {
            setIsModalActive(visible);

            if (visible && !refInitialized.current) {
                refInitialized.current = true;
                logEvent({ message: 'dialog shown', dialog: title, variant, safeAreaLeft, safeAreaRight });
                EventLogger.setGlobalConfig('dialog', title);
            } else if (!visible && refInitialized.current) {
                refInitialized.current = false;
                EventLogger.setGlobalConfig('dialog', null);
                logEvent({ message: 'dialog closed', dialog: title });
            }
            return;
        }

        if (visible && !isModalActive) {
            setIsModalActive(true);
            animPos.setValue(initialPos);
            setIsAnimating(true);
            Animated.timing(animPos, {
                toValue: 0,
                duration: 220,
                useNativeDriver: true,
            }).start(() => {
                setIsAnimating(true); // Should be false but matches logic to signal end of move
                setIsAnimating(false);
                if (!refInitialized.current) {
                    refInitialized.current = true;
                    logEvent({ message: 'dialog shown', dialog: title, variant, safeAreaLeft, safeAreaRight });
                    EventLogger.setGlobalConfig('dialog', title);
                }
            });
        } else if (!visible && isModalActive) {
            setIsAnimating(true);
            Animated.timing(animPos, {
                toValue: initialPos,
                duration: 220,
                useNativeDriver: true,
            }).start(() => {
                setIsAnimating(false);
                setIsModalActive(false);
                if (refInitialized.current) {
                    refInitialized.current = false;
                    EventLogger.setGlobalConfig('dialog', null);
                    logEvent({ message: 'dialog closed', dialog: title });
                }
            });
        }
    }, [visible, isModalActive, animPos, initialPos, variant, logEvent, title, safeAreaLeft, safeAreaRight]);

    useUnmountEffect(() => {
        if (refInitialized.current) {
            refInitialized.current = false;
            EventLogger.setGlobalConfig('dialog', null);
            logEvent({ message: 'dialog closed', dialog: title });
        }
    });

    // Symmetric, not directional: the header title and the (centered) footer button bar would
    // look optically off-balance if only the cutout side were padded. The dialog's own
    // background always runs to the physical edge (see statusBarTranslucent/
    // navigationBarTranslucent on the Modals below) - only this content-side padding keeps text
    // and controls clear of the cutout.
    const safeAreaPad = variant === 'full' ? Math.max(safeAreaLeft, safeAreaRight) : 0;

    const styles = getStyles({ width, height, minWidth, minHeight, variant, isCompact, stripHeight, safeAreaPad, nested });

    // FIXES_BACKLOG #52 — workaround for a React Native new-architecture defect on iOS: when a
    // child view is added to an already-mounted subtree inside a <Modal>, Fabric calls
    // mountChildComponentView without a following finalizeUpdates, so the new view is never laid
    // out until some *later* commit forces the pass. The visible effect is a footer that paints
    // one structural change late: the rider's Start button appeared only once the button set
    // changed again (or a tap forced a commit), leaving them with Cancel as the only option on a
    // slow ride start. Initial mount is unaffected, so keying the footer on the button set turns
    // every change into a fresh subtree mount instead of an insertion into a mounted one.
    // Remove once RN fixes this upstream — facebook/react-native#49717, #47694, #48245, #51424.
    const buttonSignature = buttons?.map(b => b.id).join('|') ?? '';

    const gradientColors = colors.dialogBackground;

    const BackgroundContainer = Platform.OS === 'web' ? View : LinearGradient;
    const backgroundStyle = Platform.OS === 'web'
        ? [styles.container, { backgroundColor: gradientColors[gradientColors.length - 1] }]
        : styles.container;

    if (variant === 'full' && !isModalActive && !isAnimating) {
        return null;
    }

    if (variant === 'full') {
        const dynamicTransform = isCompact 
            ? { translateY: animPos } 
            : { translateX: animPos };

        return (
            <Modal
                transparent={true}
                visible={isModalActive}
                supportedOrientations={['landscape']}
                animationType="none"
                presentationStyle="overFullScreen"
                onRequestClose={onRequestClose}
                statusBarTranslucent
                navigationBarTranslucent
            >
                <GestureHandlerRootView style={[styles.fullScreenWrapper, keyboardSpaceStyle]}>
                    <Animated.View style={[
                        styles.fullScreenWrapper,
                        { transform: [dynamicTransform] },
                    ]}>
                        <View style={styles.fullLayout}>
                            <TouchableOpacity
                                style={styles.strip}
                                onPress={onOutsideTap}
                                activeOpacity={1}
                                // an invisible tap zone, not a control: keep it out of the D-pad
                                // focus (accessible makes a view focusable on Android)
                                focusable={false}
                                accessible={false}
                            />
                            <BackgroundContainer
                                colors={gradientColors}
                                style={[backgroundStyle, styles.fullContentArea, style]}
                            >
                                <View testID="dialog-safe-area" style={styles.fullSafeArea}>
                                    <DialogContent
                                        title={title}
                                        titleStyle={titleStyle}
                                        scrollable={scrollable}
                                        buttons={buttons}
                                        buttonSignature={buttonSignature}
                                        footerNote={footerNote}
                                        styles={styles}
                                    >
                                        {children}
                                    </DialogContent>
                                </View>
                            </BackgroundContainer>
                        </View>
                    </Animated.View>
                </GestureHandlerRootView>
            </Modal>
        );
    }

    return (
        <Modal
            transparent
            visible={isModalActive}
            animationType="fade"
            onRequestClose={onRequestClose}
            presentationStyle="overFullScreen"
            supportedOrientations={['landscape']}
            statusBarTranslucent
            navigationBarTranslucent
        >
            <GestureHandlerRootView style={[styles.fullScreenWrapper, keyboardSpaceStyle]}>
                <TouchableWithoutFeedback onPress={onOutsideTap} focusable={false} accessible={false}>
                    <View style={styles.overlay}>
                        <TouchableWithoutFeedback focusable={false} accessible={false}>
                            <BackgroundContainer
                                colors={gradientColors}
                                style={[backgroundStyle, style]}
                            >
                                <DialogContent
                                    title={title}
                                    titleStyle={titleStyle}
                                    scrollable={scrollable}
                                    buttons={buttons}
                                    buttonSignature={buttonSignature}
                                    footerNote={footerNote}
                                    styles={styles}
                                >
                                    {children}
                                </DialogContent>
                            </BackgroundContainer>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </GestureHandlerRootView>
        </Modal>
    );
};

type StyleProps = {
    width: number | undefined,
    height: number | undefined,
    minWidth: DimensionValue | undefined,
    minHeight: DimensionValue | undefined,
    variant?: DialogVariant,
    nested?: boolean
}

const getStyles = ({ width, height, minWidth, minHeight, variant = 'details', isCompact, safeAreaPad, nested=false }: StyleProps & { isCompact: boolean, stripHeight: number, safeAreaPad: number }) => {
    const isInfoVariant = variant === 'info';

    return StyleSheet.create({
        overlay: {
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: 'transparent', // No dimming - keep screen fully visible
        },
        container: {
            minWidth: minWidth ?? (variant === 'details' ? '50%' : undefined),
            minHeight: minHeight ?? (variant === 'details' ? '80%' : 180),
            width,
            height,
            maxHeight: variant === 'full' ? '100%' : '80%',
            borderRadius: variant === 'full' ? 0 : 12,
            overflow: 'hidden',
            color: colors.text,
            // Shadow and thin white frame for info variant only
            ...( (isInfoVariant||nested) && {
                borderWidth: 1,
                borderColor: 'white',
                shadowColor: '#000',
                shadowOffset: { width: 4, height: 8 },
                shadowOpacity: 0.75,
                shadowRadius: 16,
                elevation: 24,
            }),
        },
        header: {
            padding: 16,
            borderBottomWidth: 1,
            borderBottomColor: colors.dialogBorder ?? 'rgba(255,255,255,0.1)',
        },
        title: {
            fontSize: textSizes.dialogTitle,
            fontWeight: 'bold',
            color: colors.text,
        },
        scrollArea: {
            flexShrink: 1,
            flexGrow: variant === 'info' ? 0 : 1,
            padding: 8,
        },
        content: {
            flexGrow: variant === 'details' || variant === 'full' ? 1 : 0,
            padding: 2,
            color: colors.text,
        },
        // without Dialog's own ScrollView, the children scroll themselves: they need a bounded
        // height, so the content shrinks to the space between header and footer instead of
        // growing to the children's full height and running under the footer
        contentBounded: {
            flexShrink: 1,
            minHeight: 0,
        },
        footer: {
            borderTopWidth: 1,
            borderTopColor: colors.dialogBorder ?? 'rgba(255,255,255,0.1)',
        },
        footerWithNote: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        footerSide: {
            flex: 1,
            paddingHorizontal: 16,
        },
        footerNote: {
            color: colors.text,
            fontSize: textSizes.smallText,
        },
        fullScreenWrapper: {
            flex: 1,
        },
        fullLayout: {
            flex: 1,
            flexDirection: isCompact ? 'column' : 'row',
        },
        strip: {
            height: isCompact ? 0 : '100%',
            width: isCompact ? '100%' : 0,
        },
        // The dialog's own gradient/background always runs to the physical screen edge
        // (statusBarTranslucent/navigationBarTranslucent on the Modals let the window draw under
        // the notch/cutout) - this padding only keeps the *content* (header, buttons) clear of it.
        // It sits on a plain View inside the gradient, not on the gradient itself: on iOS,
        // react-native-linear-gradient is a Paper view mounted through Fabric's legacy interop
        // layer, which shrinks the native view by its own padding and then offsets the children
        // by that padding again - the gradient started at the inset and the content was cut off
        // on the right by the same amount (#512).
        fullSafeArea: {
            flex: 1,
            paddingLeft: safeAreaPad,
            paddingRight: safeAreaPad,
        },
        fullContentArea: {
            flex: 1,
            height: isCompact ? undefined : '100%',
            borderRadius: 0,
            maxHeight: '100%',
        },
    });
};