import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { Icon, IconName } from '../Icon';
import { colors, textSizes } from '../../theme';
import { getTvInsets } from '../../utils/tvInsets';
import { METRIC_ICON, RideDashboardViewProps, getValueColor, ActivityDashboardItem, WorkoutDashboardLine } from './types';

const SEPARATOR_WIDTH = 1; // styles.separator's own width, below
// A TV is read from the bike, across the room: grey text on a see-through bar is lost over a bright map
const BAR_COLOR = isTV() ? 'rgba(0, 0, 0, 0.7)' : 'rgba(0, 0, 0, 0.45)';
const MINOR_TEXT_COLOR = isTV() ? colors.text : colors.disabled;
// On a TV everything is drawn larger (see withTvScale), which leaves too little width for equal columns.
// This is the width each metric needs at full size for its longest usual value: "1:02:33", "123.45 km",
// "36.9 km/h", "1000 W", "-12.3 %", "158 bpm", "105 rpm". If they don't fit together, all shrink alike.
const TV_COLUMN_WIDTH: Record<string, number> = {
    Time: 116,
    Distance: 154,
    Speed: 134,
    Power: 122,
    Slope: 124,
    Heartrate: 122,
    Cadence: 120,
    Gear: 92,
};
const TV_DEFAULT_COLUMN_WIDTH = 122;
const getTvColumnWidth = (item: ActivityDashboardItem) => TV_COLUMN_WIDTH[item.title] ?? TV_DEFAULT_COLUMN_WIDTH;
const CONTAINER_H_PADDING = 8; // styles.container's own paddingHorizontal, below — applies on both sides
const CONTAINER_V_PADDING = 4;

// The columns have fixed widths, so the values can only grow a little with the system's font size
const MAX_FONT_SCALE = 1.15;

export const RideDashboardView = ({ items, layout = 'icon-top', compact = false, workoutShoutout = null }: RideDashboardViewProps) => {
    const {width} = Dimensions.get('screen')
    const showWorkoutShoutout = !!workoutShoutout;

    const minColWidth = 70; // Minimum column width for calculation in compact mode
    const maxCols = Math.floor(width / minColWidth);
    const visibleItems = compact ? items.slice(0, maxCols) : items;

    const isTvBar = compact && isTV();
    // the bar itself reaches the TV's edges, its values keep clear of them
    const tvInsets = getTvInsets();
    const tvPadding = {
        paddingTop: CONTAINER_V_PADDING + tvInsets.top,
        paddingLeft: CONTAINER_H_PADDING + (compact ? tvInsets.left : 0),
        paddingRight: CONTAINER_H_PADDING + (compact ? tvInsets.right : 0),
    };
    const tvBarWidth = width - tvPadding.paddingLeft - tvPadding.paddingRight - Math.max(0, visibleItems.length - 1) * SEPARATOR_WIDTH;
    const tvNeededWidth = visibleItems.reduce((sum, item) => sum + getTvColumnWidth(item), 0);
    const getCompactColWidth = (item: ActivityDashboardItem) =>
        isTvBar ? tvBarWidth * getTvColumnWidth(item) / tvNeededWidth : width / visibleItems.length;

    // Base width for non-compact mode (icon-top layout)
    const colWidthBase = 90;
    const sizeBase = isTvBar ? colWidthBase * Math.min(1, tvBarWidth / tvNeededWidth) : colWidthBase;

    // Sizing for icon-top (and compact mode)
    const iconSizeTop = sizeBase * 0.28;
    const valueSize = sizeBase * 0.32;
    const unitSize = sizeBase * 0.16;
    const secValueSize = sizeBase * 0.22;
    const secUnitSize = sizeBase * 0.14;

    // Sizing for icon-left layout (non-compact only)
    const iconSizeLeft = valueSize; // Fix 1: Reduce icon size to match value font height
    const colWidthLeft = colWidthBase + iconSizeLeft + 6; // Fix 1: Adjust column width

    // The workout shoutout must share the metrics row's exact left/right edges. In normal/tablet
    // layout the row is intrinsically sized (centered, not stretched), so its width is computed
    // analytically here from the same per-column width `renderMetric` uses below — deliberately
    // not measured via onLayout, which this codebase has already found unreliable under both the
    // Jest test renderer and the Storybook react-native-web renderer (see WorkoutGraph's smart
    // wrapper), and would otherwise leave the shoutout permanently hidden in both tests and
    // stories. In compact layout the container is `alignSelf: 'stretch'` (see `container` style
    // below), so its actual rendered width is simply the full window width — same value
    // `getRideDashboardWidth()`'s own `compact` branch already uses.
    const nonCompactColWidth = layout === 'icon-left' ? colWidthLeft : colWidthBase;
    const metricsRowWidth = compact
        ? width
        : visibleItems.length * nonCompactColWidth
            + Math.max(0, visibleItems.length - 1) * SEPARATOR_WIDTH
            + CONTAINER_H_PADDING * 2;

    // Data helpers
    const getPrimary = (item: ActivityDashboardItem) => item.data[0];
    const getSecondary = (item: ActivityDashboardItem) => (item.data.length > 1 ? item.data[1] : null);

    const renderMetric = (item: ActivityDashboardItem, index: number) => {
        const primary = getPrimary(item);
        const secondary = getSecondary(item);
        const iconName = (METRIC_ICON[item.title] ?? 'activity') as IconName;
        const primaryColor = getValueColor(item.dataState);

        const isLast = index === visibleItems.length - 1;

        // Determine effective layout
        const effectiveLayout = compact ? 'icon-left' : (layout ?? 'icon-top');
        
        const currentColWidth =
            compact
                ? getCompactColWidth(item)
                : (effectiveLayout === 'icon-left' ? colWidthLeft : colWidthBase);
        const currentIconSize = (effectiveLayout === 'icon-left' && !compact) ? iconSizeLeft : iconSizeTop;
        
        // Fix 2: Smaller font for Time column only in compact or icon-left mode
        const isTimeColumn = item.title === 'Time';
        const effectiveValueSize =  isTimeColumn
            ? valueSize * 0.75
            : valueSize;
        // Same reasoning extended to the secondary (remaining-time) value — icon-top's colWidthBase
        // is a fixed 90dp with no icon-width bonus (unlike icon-left's colWidthLeft), and a
        // remaining-time string like "-1:51:53" doesn't fit at the un-shrunk size, wrapping the
        // Text onto a second line and growing the whole tile's (and dashboard row's) height. Found
        // on a real device, Wave 6 session: this only ever showed up at >7 tiles (icon-top layout),
        // never in icon-left, where the wider column already had enough room by coincidence.
        const effectiveSecValueSize = isTimeColumn
            ? secValueSize * 0.75
            : secValueSize;

        // Secondary row is never shown in compact mode, and is replaced wholesale by the
        // workout shoutout line (below) when one is supplied — not shown alongside it.
        const showSecondaryRow = secondary && !compact && !showWorkoutShoutout;

        if (effectiveLayout === 'icon-top') {
            return (
                <React.Fragment key={`${item.title}-${index}`}>
                    <View style={[styles.metricCol, { width: currentColWidth }]}>
                        <Icon name={iconName} size={currentIconSize} color={primaryColor} />
                        <View style={styles.valueRow}>
                            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { fontSize: effectiveValueSize, color: primaryColor }]}>
                                {primary.value ?? '--'}
                            </Text>
                            {primary.unit && (
                                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.unit, { fontSize: unitSize }]}>
                                    {primary.unit}
                                </Text>
                            )}
                        </View>
                        {showSecondaryRow && (
                            <View style={styles.valueRow}>
                                <Text maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[styles.secValue, { fontSize: effectiveSecValueSize }]}
                                    numberOfLines={1}
                                >
                                    {secondary.value ?? '--'}
                                </Text>
                                {secondary.unit && (
                                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secUnit, { fontSize: secUnitSize }]} numberOfLines={1}>
                                        {secondary.unit}
                                    </Text>
                                )}
                                {secondary.label && (
                                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secUnit, { fontSize: secUnitSize }]} numberOfLines={1}>
                                        {secondary.label}
                                    </Text>
                                )}
                            </View>
                        )}
                    </View>
                    {!isLast && <View style={styles.separator} />}
                </React.Fragment>
            );
        } else { // effectiveLayout === 'icon-left' (implies !compact or compact=true)
            return (
                <React.Fragment key={`${item.title}-${index}`}>
                    <View style={[styles.metricColLeft, { width: currentColWidth }]}>
                        <Icon name={iconName} size={currentIconSize} color={primaryColor} />
                        <View style={styles.valueStack}>
                            <View style={styles.valueRow}>
                                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { fontSize: effectiveValueSize, color: primaryColor }]}>
                                    {primary.value ?? '--'}
                                </Text>
                                {primary.unit && (
                                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.unit, { fontSize: unitSize }]}>
                                        {primary.unit}
                                    </Text>
                                )}
                            </View>
                            {showSecondaryRow && (
                                <View style={styles.valueRow}>
                                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secValue, { fontSize: secValueSize }]}>
                                        {secondary.value ?? '--'}
                                    </Text>
                                    {secondary.unit && (
                                        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secUnit, { fontSize: secUnitSize }]}>
                                            {secondary.unit}
                                        </Text>
                                    )}
                                    {secondary.label && (
                                        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secUnit, { fontSize: secUnitSize }]}>
                                            {secondary.label}
                                        </Text>
                                    )}
                                </View>
                            )}
                        </View>
                    </View>
                    {!isLast && <View style={styles.separator} />}
                </React.Fragment>
            );
        }
    };

    return (
        <View style={styles.wrapper}>
            <View testID="ride-dashboard-bar" style={[styles.container, { alignSelf: compact ? 'stretch' : 'center' }, isTV() && tvPadding]}>
                {visibleItems.map((item, index) => renderMetric(item, index))}
            </View>
            {showWorkoutShoutout && (
                <WorkoutShoutoutLine
                    line={workoutShoutout as WorkoutDashboardLine}
                    width={metricsRowWidth}
                    fontSize={compact ? textSizes.subtitle : valueSize}
                    numberOfLines={compact ? 1 : 2}
                />
            )}
        </View>
    );
};

// Workout-ride-screen-only shoutout that takes over the normal-layout second line
// (workout-ride-page-service-design.md §3.3): one fully-composed sentence, e.g. "260W at
// 100-120HR for 5min - VO2 max (3/5)" — no separate power/duration/remaining chips (those are
// already live on WorkoutStepsList's current-step row; repeating them here was the pre-1.0
// design and is now considered wrong, session 3.3 rework). `width` matches the metrics row above
// it exactly, so the two share left/right boundaries instead of one being centered narrower/wider
// than the other.
//
// Shown in compact (phone) layout too (session revisit, 2026-09-02): WorkoutStepsList's
// current-step row only ever shows the *remaining* time on the current step, never its planned
// duration/target — the shoutout is the only place that context exists, so hiding it on phone
// left riders without it. Uses `RideOverlay`'s already-proven-fitting `fallbackShoutoutText`
// sizing (`textSizes.subtitle`, one line) rather than the tablet's larger `valueSize`/two-line
// treatment, which was tuned for a much wider, centered row.
const WorkoutShoutoutLine = ({
    line,
    width,
    fontSize,
    numberOfLines,
}: {
    line: WorkoutDashboardLine
    width: number
    fontSize: number
    numberOfLines: number
}) => (
    <View testID="workout-shoutout" style={[styles.shoutout, { width, alignSelf: 'center' }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.shoutoutText, { fontSize }]} numberOfLines={numberOfLines}>
            {line.text}
        </Text>
    </View>
);

const styles = StyleSheet.create({
    wrapper: {
        alignSelf: 'stretch',
    },
    container: {
        flexDirection: 'row',
        backgroundColor: BAR_COLOR,
        paddingHorizontal: CONTAINER_H_PADDING,
        paddingVertical: CONTAINER_V_PADDING,
        alignItems: 'center',
    },
    shoutout: {
        backgroundColor: BAR_COLOR,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    shoutoutText: {
        color: colors.text,
        fontWeight: '700',
        textAlign: 'center',
    },
    metricCol: {
        alignItems: 'center',
        paddingHorizontal: 4,
        gap: 2,
    },
    metricColLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 4,
        gap: 6,
    },
    valueStack: {
        flexDirection: 'column',
        gap: 2,
    },
    valueRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 2,
    },
    value: {
        color: colors.text,
        fontWeight: '700',
    },
    unit: {
        color: MINOR_TEXT_COLOR,
        fontWeight: '400',
    },
    secValue: {
        color: MINOR_TEXT_COLOR,
        fontWeight: '600',
    },
    secUnit: {
        color: MINOR_TEXT_COLOR,
        fontWeight: '400',
    },
    separator: {
        width: SEPARATOR_WIDTH,
        alignSelf: 'stretch',
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        marginVertical: 4,
    },
});
