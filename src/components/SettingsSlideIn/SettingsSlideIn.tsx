import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View,
    StyleSheet,
    Animated,
    ScrollView,
    TouchableOpacity,
    TouchableWithoutFeedback,
    useWindowDimensions,
    Platform,
    Text,
    DimensionValue,
    Dimensions,
    findNodeHandle,
    BackHandler
} from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { SettingsSlideInProps } from './types';
import { colors, textSizes } from '../../theme';
import { COMPACT_NAV_HEIGHT } from '../NavigationBar/NavigationBarViewCompact';
import { useLogging, useScreenLayout } from '../../hooks';

const gradientColors = colors.dialogBackground;
const BackgroundContainer = Platform.OS === 'web' ? View : (LinearGradient as any);
const panelBackgroundStyle = Platform.OS === 'web'
    ? { backgroundColor: gradientColors[gradientColors.length - 1] }
    : { flex: 1 };

const MIN_ROW_HEIGHT = 48;
const MAX_ROW_HEIGHT = 64;
const LIST_VERTICAL_PADDING = 12;

/**
 * Row height for the compact (full-width, short) panel, so that every section is visible without
 * scrolling. Only when even the minimum touch-target height cannot fit all rows, the height is
 * chosen so that the last visible row is cut in half, signalling that the list continues.
 */
export const computeCompactRowHeight = (available: number, count: number): number => {
    if (count <= 0 || available <= 0) {
        return MIN_ROW_HEIGHT;
    }
    const fitting = available / count;
    if (fitting >= MIN_ROW_HEIGHT) {
        return Math.min(fitting, MAX_ROW_HEIGHT);
    }
    const wholeRows = Math.max(Math.floor(available / MIN_ROW_HEIGHT - 0.5), 0);
    return available / (wholeRows + 0.5);
};

interface SectionRowProps {
    label: string;
    isFirst: boolean;
    isLast: boolean;
    /** the panel is open: the first row gets the remote's focus */
    visible: boolean;
    /** set for the compact panel only */
    height?: number;
    onPress: (label: string) => void;
}

/**
 * The panel lies over the page and the navigation bar, which stay focusable. With a TV remote, the
 * focus starts on the first row, and every direction without another row leads to the row itself
 * (nextFocus... takes the view's tag), rather than to something hidden below the panel.
 */
const SectionRow = ({ label, isFirst, isLast, visible, height, onPress }: SectionRowProps) => {
    const [tag, setTag] = useState<number | undefined>(undefined);
    const onRef = useCallback((node: React.ComponentRef<typeof TouchableOpacity> | null) => {
        setTag(node ? findNodeHandle(node) ?? undefined : undefined);
    }, []);
    const handlePress = useCallback(() => onPress(label), [onPress, label]);
    const ownTag = isTV() ? tag : undefined;

    return (
        <TouchableOpacity
            ref={onRef}
            hasTVPreferredFocus={isTV() && visible && isFirst}
            nextFocusLeft={ownTag}
            nextFocusRight={ownTag}
            nextFocusUp={isFirst ? ownTag : undefined}
            nextFocusDown={isLast ? ownTag : undefined}
            style={height === undefined ? styles.row : [styles.row, styles.rowCompact, { height }]}
            onPress={handlePress}
            testID={`section-${label}`}
        >
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
    );
};

export const SettingsSlideIn = ({
    visible,
    sections,
    onClose,
    onSectionPress
}: SettingsSlideInProps) => {
    const { width: screenWidth } = useWindowDimensions();
    const { logEvent } = useLogging('SettingsSlideIn');
    const layout = useScreenLayout();
    const isCompact = layout === 'compact';
    // Layout calculations
    const stripSize = isCompact ? COMPACT_NAV_HEIGHT : 150;
    const panelWidth = screenWidth * 0.35;
    // Dimensions.get('screen'), not useWindowDimensions() - confirmed on-device that the window
    // height under-reports the true screen by ~15dp (the gesture-bar inset), even though the app
    // actually renders behind it. Using the window value here left the compact panel short of
    // the real bottom edge by exactly that amount.
    const rawScreenHeight = Dimensions.get('screen').height;
    const totalSize = isCompact ? rawScreenHeight : (stripSize + panelWidth);
    const { bottom: bottomInset, left, right } = useSafeAreaInsets();
    // on a TV, the shell doesn't inset the bar this panel is mounted in (see ListPageShell)
    const sidePadding = isTV() ? { paddingLeft: left, paddingRight: right } : undefined;
    const compactRowHeight = isCompact
        ? computeCompactRowHeight(
            rawScreenHeight - stripSize - bottomInset - 2 * LIST_VERTICAL_PADDING,
            sections.length
        )
        : undefined;

    // Start off-screen
    const animPos = useRef(new Animated.Value(-totalSize)).current;
    
    // Track animation state to handle backdrop visibility and pointer events
    const [isAnimating, setIsAnimating] = useState(false);
    const [isFullyClosed, setIsFullyClosed] = useState(!visible);

    // Android Back (a TV remote's Back key, the system back gesture) closes the panel instead of
    // leaving the app. Registered while open, after the app-level handler, so it is asked first.
    useEffect(() => {
        if (Platform.OS !== 'android' || !visible) {
            return undefined;
        }
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            logEvent({ message: 'back pressed', eventSource: 'user' });
            onClose();
            return true;
        });
        return () => subscription.remove();
    }, [visible, onClose, logEvent]);
    const hasMountedRef = useRef(false);

    useEffect(() => {
        if (!hasMountedRef.current) {
            hasMountedRef.current = true;
            if (!visible) {
                return;
            }
        }

        const targetValue = visible ? 0 : -totalSize;
        
        if (visible) {
            setIsFullyClosed(false);
        }
        setIsAnimating(true);

        Animated.timing(animPos, {
            toValue: targetValue,
            duration: 220,
            useNativeDriver: true,
        }).start(() => {
            setIsAnimating(false);
            if (!visible) {
                setIsFullyClosed(true);
            }
        });
    }, [visible, animPos, totalSize]);

    const handleSectionPress = (label: string) => {
        logEvent({ message: 'menu item clicked', item: label, eventSource: 'user' });
        onSectionPress(label);
    };

    if (isFullyClosed && !isAnimating) {
        return null;
    }

    const backdropPointerEvents = visible ? 'auto' : 'none';
    const backdropOpacity = visible ? 1 : 0;

    const dynamicContainerStyle = isCompact
        ? { height: totalSize, width: '100%' as DimensionValue , flexDirection: 'column' as const }
        : { width: totalSize, flexDirection: 'row' as const };

    const dynamicTransform = isCompact 
        ? { translateY: animPos } 
        : { translateX: animPos };

    const dynamicStripStyle = isCompact 
        ? { height: stripSize, width: '100%' as DimensionValue } 
        : { width: stripSize, height: '100%' as DimensionValue };

    const dynamicPanelStyle = isCompact
        ? { flex: 1, width: '100%' as DimensionValue }
        : { width: panelWidth, height: '100%' as DimensionValue };

    return (
        <View
            style={StyleSheet.absoluteFill}
            pointerEvents={visible || isAnimating ? 'box-none' : 'none'}
            testID="settings-slide-in"
        >
            {/* Backdrop */}
            <TouchableWithoutFeedback onPress={onClose} focusable={!isTV()} accessible={!isTV()}>
                <View 
                    style={[styles.backdrop, { opacity: backdropOpacity }]} 
                    pointerEvents={backdropPointerEvents} 
                    testID="settings-backdrop"
                />
            </TouchableWithoutFeedback>

            {/* Sliding Unit (Tap Zone + Panel) */}
            <Animated.View
                style={[
                    styles.panelContainer,
                    dynamicContainerStyle,
                    { transform: [dynamicTransform] }
                ]}
            >
                {/* Transparent Tap Zone */}
                <TouchableOpacity 
                    onPress={onClose} 
                    // the remote closes the panel with Back; elsewhere this is the way to close it
                    // with a screen reader
                    focusable={!isTV()}
                    accessible={!isTV()}
                    accessibilityRole="button"
                    accessibilityLabel="Close settings"
                    style={[styles.stripZone, dynamicStripStyle]} 
                    testID="settings-slide-in-tap-zone"
                />

                {/* Sections Panel */}
                <BackgroundContainer
                    colors={gradientColors}
                    style={[panelBackgroundStyle, dynamicPanelStyle]}
                >
                    <ScrollView
                        style={styles.content}
                        contentContainerStyle={[isCompact ? styles.contentContainerCompact : styles.contentContainer, sidePadding]}
                        testID="settings-slide-in-scroll"
                    >
                        {sections.map((section, index) => (
                            <SectionRow
                                key={section.label}
                                label={section.label}
                                isFirst={index === 0}
                                isLast={index === sections.length - 1}
                                visible={visible}
                                height={compactRowHeight}
                                onPress={handleSectionPress}
                            />
                        ))}
                    </ScrollView>
                </BackgroundContainer>
            </Animated.View>
        </View>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(0,0,0,0.4)',
    },
    panelContainer: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        zIndex: 1000,
    },
    stripZone: {
        alignSelf: 'stretch',
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        paddingTop: 20,
        // Rows can exceed the panel height on short landscape phones; keep the last one clear of the edge
        paddingBottom: 20,
    },
    contentContainerCompact: {
        paddingVertical: LIST_VERTICAL_PADDING,
    },
    rowCompact: {
        paddingVertical: 0,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 20,
        // No safe-area inset here: this panel is nested inside ListPageShell's own tree, which
        // already shifts everything (including where this mounts) clear of the notch/cutout via
        // its own paddingLeft/paddingRight - adding it again here doubled the inset.
        paddingHorizontal: 20,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.15)',
    },
    label: {
        color: colors.text,
        fontSize: textSizes.listEntry,
    },
    chevron: {
        color: colors.text,
        fontSize: textSizes.listEntry,
    },
});