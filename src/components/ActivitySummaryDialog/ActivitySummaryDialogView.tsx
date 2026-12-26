import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions } from 'react-native';
import { formatTime, useUnitConverter } from 'incyclist-services';
import { Dialog } from '../Dialog';
import { FreeMap } from '../FreeMap';
import { ActivityGraph } from '../ActivityGraph';
import { WorkoutGraph } from '../WorkoutGraph';
import { ActivitySaveError, ActivitySummaryDialogViewProps, VideoRemovalNotice } from './types';
import type { ActivitySummaryDonation, DonationChannelId } from 'incyclist-services';
import { isFormattedNumber } from '../../utils/formattedNumber';
import { ButtonProps } from '../ButtonBar/types';
import { colors, textSizes } from '../../theme';
import { useScreenLayout } from '../../hooks';
import { ErrorBoundary } from '../ErrorBoundary';
import { SecureImage } from '../SecureImage';

const buildDialogButtons = (props: {
    isSaved: boolean;
    showSave: boolean;
    isSaving: boolean;
    showContinue: boolean;
    onClose: () => void;
    onSave: () => void;
    onDelete: () => void;
}): ButtonProps[] => {
    const { isSaved, showSave, isSaving, showContinue, onClose, onSave, onDelete } = props;

    if (isSaved) {
        return [{ label: 'Close', onClick: onClose, primary: true, preferredFocus: true }];
    }

    const buttons: ButtonProps[] = [];
    if (showSave) {
        buttons.push({ label: isSaving ? 'Saving...' : 'Save', onClick: onSave, primary: true, preferredFocus: true, disabled: isSaving });
    }
    buttons.push({ label: 'Delete', onClick: onDelete, primary: false, disabled: false });
    if (showContinue) {
        buttons.push({ label: 'Close', onClick: onClose, primary: false, disabled: false });
    }

    return buttons;
};

// "The video for this route is removed..." / "...is kept..." - only when a "for this ride"
// download is pending removal (or was just kept instead) on leaving. `pending` and `kept` are
// never both false when `videoRemoval` is set at all (RidePageService.buildVideoRemoval only
// ever returns undefined otherwise), so `kept` alone decides which line applies.
const VideoRemovalLine = ({ videoRemoval, isCompact, onVideoKeepInstead }: {
    videoRemoval?: VideoRemovalNotice;
    isCompact: boolean;
    onVideoKeepInstead?: () => void;
}) => {
    if (!videoRemoval)
        return null;

    const deviceWord = isCompact ? 'iPhone' : 'iPad';
    const text = videoRemoval.kept
        ? `The video is kept on this ${deviceWord} for your next rides.`
        : `The video for this route is removed from this ${deviceWord} when you leave the ride.`;

    return (
        <View style={styles.videoRemovalRow}>
            <Text style={styles.videoRemovalText}>{text}</Text>
            {!videoRemoval.kept && onVideoKeepInstead && (
                <TouchableOpacity onPress={onVideoKeepInstead} accessibilityLabel="Keep it instead" style={styles.videoRemovalLinkHitArea}>
                    <Text style={styles.videoRemovalLink}>Keep it instead</Text>
                </TouchableOpacity>
            )}
        </View>
    );
};

// Why the ride could not be saved. The ride stays unsaved, so the rider can fix the cause and save again.
const SaveErrorLine = ({ saveError }: { saveError?: ActivitySaveError }) => {
    if (!saveError)
        return null;

    const text = saveError === 'storage-full'
        ? 'Your ride is not saved yet: the storage of this device is full. Free up space and tap Save again.'
        : 'Your ride could not be saved. Please tap Save to try again.';

    return <Text style={styles.saveError} accessibilityRole="alert">{text}</Text>;
};

const DonationLinkButton = ({ id, label, onDonateClicked }: {
    id: DonationChannelId;
    label: string;
    onDonateClicked?: (channelId: DonationChannelId) => void;
}) => {
    const handlePress = useCallback(() => onDonateClicked?.(id), [onDonateClicked, id]);
    return (
        <TouchableOpacity onPress={handlePress} accessibilityRole="link" accessibilityLabel={label} style={styles.donationHitArea}>
            <Text style={styles.donationLink}>{label}</Text>
        </TouchableOpacity>
    );
};

// One quiet line under the start time (same slot and style as the video-removal notice): short
// text, a link per donation channel and a Hide action. Rendered only when the service supplies
// `donation`.
const DonationLine = ({ donation, isCompact, onDonateClicked, onDonateHidden }: {
    donation?: ActivitySummaryDonation;
    isCompact: boolean;
    onDonateClicked?: (channelId: DonationChannelId) => void;
    onDonateHidden?: () => void;
}) => {
    if (!donation)
        return null;

    return (
        <View style={styles.donationRow}>
            <Text style={styles.donationText}>{isCompact ? donation.shortText : donation.text}</Text>
            {donation.links.map((link, index) => (
                <View key={link.id} style={styles.donationLinkItem}>
                    {index > 0 && <Text style={styles.donationText}>·</Text>}
                    <DonationLinkButton id={link.id} label={link.label} onDonateClicked={onDonateClicked} />
                </View>
            ))}
            <TouchableOpacity onPress={onDonateHidden} accessibilityRole="button" accessibilityLabel={donation.hideLabel} style={[styles.donationHitArea, styles.donationHide]}>
                <Text style={styles.donationHideText}>{donation.hideLabel}</Text>
            </TouchableOpacity>
        </View>
    );
};

const safeNum = (v: any): number | undefined => {
    try {
        if (v === undefined || v === null) return undefined;
        if (typeof v === 'object' && 'value' in v) return (v as { value: number }).value;
        if (typeof v === 'number') return v;
    }
    catch {} 
    return undefined
};

export const ActivitySummaryDialogView = (props: ActivitySummaryDialogViewProps) => {
    const {
        activity,
        showMap,
        showSave,
        showContinue,
        showWorkoutSummary,
        workoutGraph,
        preview,
        units,
        isSaving,
        isSaved,
        showDeleteConfirm,
        onSave,
        onClose,
        onDelete,
        onDeleteConfirm,
        onDeleteCancel,
        onShareFile,
        compact,
        videoRemoval,
        onVideoKeepInstead,
        donation,
        saveError,
        onDonateClicked,
        onDonateHidden,
    } = props;

    const layout = useScreenLayout();
    const isCompact = compact ?? layout === 'compact';
    const converter = useUnitConverter();

    const { width: screenWidth } = useWindowDimensions();
    const graphMinHeight = Math.round(screenWidth * 3 / 4);
    const graphContainerStyle = { ...styles.graphContainer, minHeight: graphMinHeight };

    const dialogButtons = buildDialogButtons({ isSaved, showSave, isSaving, showContinue, onClose, onSave, onDelete });

    const renderKeyFact = (label: string, value: any, unitKey?: 'distance' | 'elevation' | 'speed' | 'time' | 'power') => {
        let displayValue: string;
        let displayUnit: string = '';

        if (isFormattedNumber(value)) {
            displayValue = value.value.toFixed(1);
            displayUnit = value.unit;
        } else if (typeof value === 'number') {
            if (unitKey === 'distance') {
                displayValue = (converter.convert(value, 'distance', { from: 'm' })??value).toFixed(1);
                displayUnit = converter.getUnit('distance');
            } else if (unitKey === 'elevation') {
                displayValue = Math.round(converter.convert(value, 'elevation', { from: 'm' })??value).toString();
                displayUnit = converter.getUnit('elevation');
            } else if (unitKey === 'time') {
                displayValue = formatTime(value as number, true);
            } else if (unitKey === 'power') {
                displayValue = value.toFixed(0);
                displayUnit = 'W';
            } else {
                displayValue = value.toFixed(1);
            }
        } else if (typeof value === 'string' && value) {
            displayValue = value;
        } else {
            displayValue = '--';
        }

        return (
            <View style={styles.keyFactItem}>
                <Text style={styles.keyFactLabel}>{label}</Text>
                <Text style={styles.keyFactValue}>{displayValue}<Text style={styles.keyFactUnit}> {displayUnit}</Text></Text>
            </View>
        );
    };

    const renderTableHeader = () => (
        <View style={styles.metricTableHeaderRow}>
            <Text style={styles.metricTableHeaderCell} />
            <Text style={styles.metricTableHeaderCell}>Average</Text>
            <Text style={styles.metricTableHeaderCell}>Min</Text>
            <Text style={styles.metricTableHeaderCell}>Max</Text>
        </View>
    );

    const renderMetricRow = (label: string, stats: any, defaultUnit: string | undefined, compactMode: boolean) => {
        if (!stats) return null;

        let avgValue: string = '--';
        let minValue: string = '--';
        let maxValue: string = '--';
        let currentDisplayUnit: string | undefined = defaultUnit;

        try {
            const avg = safeNum(stats.avg);
            const min = safeNum(stats.min);
            const max = safeNum(stats.max);

            if (label === 'Speed') {
                currentDisplayUnit = converter.getUnit('speed');
                avgValue = avg !== undefined ? (converter.convert(avg, 'speed', { from: 'km/h' })??avg).toFixed(1) : '--';
                minValue = min !== undefined ? (converter.convert(min, 'speed', { from: 'km/h' })??min).toFixed(1) : '--';
                maxValue = max !== undefined ? (converter.convert(max, 'speed', { from: 'km/h' })??max).toFixed(1) : '--';
            } else {
                avgValue = avg !== undefined ? avg.toFixed(1) : '--';
                minValue = min !== undefined ? min.toFixed(0) : '--';
                maxValue = max !== undefined ? max.toFixed(0) : '--';
            }
        } catch {
            // leave defaults ('--') if anything goes wrong
        }

        if (compactMode) {
            return (
                <View style={styles.metricRowCompact}>
                    <Text style={styles.metricLabelCompact}>{label}</Text>
                    <Text style={styles.metricAvgCompact}>{avgValue}<Text style={styles.metricUnitCompact}> {currentDisplayUnit}</Text></Text>
                </View>
            );
        } else {
            return (
                <View style={styles.metricTableRow}>
                    <Text style={styles.metricTableCell}>{label}</Text>
                    <Text style={styles.metricTableCell}>{avgValue}</Text>
                    <Text style={styles.metricTableCell}>{minValue}</Text>
                    <Text style={styles.metricTableCell}>{maxValue}<Text style={styles.metricUnitTable}> {currentDisplayUnit}</Text></Text>
                </View>
            );
        }
    };

    const FileChip = ({ label, path }: { label: string; path?: string | null }) => {
        const disabled = !path;
        return (
            <TouchableOpacity
                disabled={disabled}
                onPress={() => path && onShareFile(path)}
                style={[styles.chip, disabled && styles.chipDisabled]}
            >
                <Text style={styles.chipText}>{label}</Text>
            </TouchableOpacity>
        );
    };

    const mapPoints = (activity.logs?.filter(l => l.lat != null && l.lng != null && l.lat !== undefined && l.lng !== undefined) ?? []).map(l => ({
        lat: l.lat as number,
        lng: l.lng as number,
        routeDistance: l.distance ?? 0,
        elevation: l.elevation ?? 0,
    }));

    const StatsContent = (
        <View style={styles.statsContainer}>
            <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>{activity.title}</Text>
                <View style={styles.chipsRow}>
                    <FileChip label="JSON" path={activity.fileName} />
                    <FileChip label="TCX" path={activity.tcxFileName} />
                    <FileChip label="FIT" path={activity.fitFileName} />
                </View>
            </View>

            <Text style={styles.startTime}>{new Date(activity.startTime).toLocaleString()}</Text>

            <VideoRemovalLine videoRemoval={videoRemoval} isCompact={isCompact} onVideoKeepInstead={onVideoKeepInstead} />
            <SaveErrorLine saveError={saveError} />
            <DonationLine donation={donation} isCompact={isCompact} onDonateClicked={onDonateClicked} onDonateHidden={onDonateHidden} />

            <View style={styles.keyFactsSection}>
                {renderKeyFact('Distance', activity.distance, 'distance')}
                {renderKeyFact('Duration', activity.time, 'time')}
                {renderKeyFact('Elevation', activity.totalElevation, 'elevation')}
                {renderKeyFact('Power Weighted', activity.stats?.power?.weighted, 'power')}
            </View>

            <View style={styles.metricsTableSection}>
                {!isCompact && renderTableHeader()}
                {renderMetricRow('Speed', activity.stats?.speed, units?.speed, isCompact)}
                {renderMetricRow('Power', activity.stats?.power, 'W', isCompact)}
                {renderMetricRow('Heart Rate', activity.stats?.hrm, 'bpm', isCompact)}
                {renderMetricRow('Cadence', activity.stats?.cadence, 'rpm', isCompact)}
            </View>
        </View>
    );

    const GraphContent = (
        <ErrorBoundary>
            <View style={graphContainerStyle}>
                <ActivityGraph
                    activity={activity}
                    units={units as Record<string, string>}
                />                
            </View>
        </ErrorBoundary>
    );

    const MapPreview = (
        <View style={isCompact ? styles.compactMapContainer : styles.mapContainer}>
            {showMap ? (
                <FreeMap points={mapPoints} style={styles.map} />
            ) : preview ? (
                <SecureImage source={{ uri: preview }} style={styles.previewImage} resizeMode="cover" />
            ) : (
                <View style={styles.emptyPreview} />
            )}
        </View>
    );

    // Route-less workout (no GPS/route at all) - a map/preview makes no sense here, show the
    // ridden power/HR trace against the plan instead, reusing WorkoutGraph's 'detail' mode (same
    // component the live ride screen uses, just without a live position marker - see item #19).
    const WorkoutSummaryPreview = workoutGraph ? (
        <View style={isCompact ? styles.compactMapContainer : styles.mapContainer}>
            <WorkoutGraph
                mode="detail"
                plan={workoutGraph.plan}
                actuals={workoutGraph.actuals}
                showAxes
                showFtpLine
            />
        </View>
    ) : null;

    const showWorkoutSummaryPreview = showWorkoutSummary && !!WorkoutSummaryPreview;

    // Which preview area to show (workout summary graph / map / static preview / none) is decided
    // once here, rather than repeating the same ternary in both the compact and normal layouts
    // below.
    const renderPreviewArea = () => {
        if (showWorkoutSummaryPreview) return WorkoutSummaryPreview;
        return (showMap || preview) ? MapPreview : null;
    };

    const MainContent = isCompact ? (
        <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.scrollContent}>
            {StatsContent}
            {renderPreviewArea()}
            {GraphContent}
        </ScrollView>
    ) : (
        <ScrollView style={styles.scrollContainer} contentContainerStyle={styles.scrollContent}>
            <View style={styles.topRow}>
                {renderPreviewArea()}
                <View style={styles.statsWrapper}>
                    {StatsContent}
                </View>
            </View>
            {GraphContent}
        </ScrollView>
    );

    return (
        <Dialog
            variant="full"
            title="Ride Summary"
            buttons={dialogButtons}
            // a finished ride that isn't saved has no Close: Back must not lose it
            onBack={isSaved || showContinue ? onClose : undefined}
        >
            {MainContent}

            {showDeleteConfirm && (
                <View style={styles.deleteConfirmWrapper}>
                    <Dialog
                        variant="info"
                        title="Delete Ride"
                        buttons={[
                            { label: 'No', onClick: onDeleteCancel },
                            { label: 'Yes', onClick: onDeleteConfirm, attention: true },
                        ]}
                        onOutsideClick={onDeleteCancel}
                    >
                        <Text style={styles.confirmText}>This will permanently delete this ride. Are you sure?</Text>
                    </Dialog>
                </View>
            )}
        </Dialog>
    );
};

const styles = StyleSheet.create({
    normalContainer: {
        flex: 1,
    },
    scrollContainer: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: 20,
    },
    topRow: {
        flexDirection: 'row',
        height: 400,
        marginBottom: 16,
    },
    mapContainer: {
        flex: 1,
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: 'rgba(0,0,0,0.2)',
    },
    compactMapContainer: {
        height: 150,
        width: '100%',
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: 'rgba(0,0,0,0.2)',
        marginBottom: 16,
        marginTop: 16,
    },
    map: {
        flex: 1,
    },
    previewImage: {
        flex: 1,
    },
    emptyPreview: {
        flex: 1,
    },
    statsWrapper: {
        flex: 1,
        paddingLeft: 16,
    },
    statsContainer: {
        flex: 1,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    title: {
        flex: 1,
        fontSize: textSizes.dialogTitle,
        color: colors.text,
        fontWeight: 'bold',
        marginRight: 8,
    },
    startTime: {
        fontSize: textSizes.normalText,
        color: colors.disabled,
        marginBottom: 12,
    },
    videoRemovalRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        marginBottom: 12,
        gap: 8,
    },
    videoRemovalText: {
        fontSize: textSizes.smallText,
        color: colors.text,
    },
    videoRemovalLinkHitArea: {
        minHeight: 44,
        justifyContent: 'center',
    },
    videoRemovalLink: {
        fontSize: textSizes.smallText,
        color: colors.tileIdle,
        fontWeight: '600',
    },
    saveError: {
        fontSize: textSizes.smallText,
        color: colors.error,
        fontWeight: '600',
        marginBottom: 12,
    },
    donationRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        marginBottom: 12,
        columnGap: 8,
    },
    donationText: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
    },
    donationLinkItem: {
        flexDirection: 'row',
        alignItems: 'center',
        columnGap: 8,
    },
    donationHitArea: {
        minHeight: 44,
        minWidth: 44,
        justifyContent: 'center',
    },
    donationLink: {
        fontSize: textSizes.smallText,
        color: colors.tileIdle,
        fontWeight: '600',
    },
    donationHide: {
        marginLeft: 'auto',
        alignItems: 'flex-end',
    },
    donationHideText: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
    },
    keyFactsSection: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: 20,
        gap: 8,
    },
    keyFactItem: {
        width: '48%',
        marginBottom: 4,
    },
    keyFactLabel: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
        textTransform: 'capitalize',
    },
    keyFactValue: {
        fontSize: textSizes.normalText,
        color: colors.text,
        fontWeight: '600',
    },
    keyFactUnit: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
    },
    metricsTableSection: {
        marginTop: 8,
    },
    metricTableHeaderRow: {
        flexDirection: 'row',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.1)',
        marginBottom: 4,
    },
    metricTableHeaderCell: {
        flex: 1,
        fontSize: textSizes.smallText,
        color: colors.disabled,
        fontWeight: 'bold',
        textAlign: 'center',
    },
    metricTableRow: {
        flexDirection: 'row',
        paddingVertical: 4,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)',
    },
    metricTableCell: {
        flex: 1,
        fontSize: textSizes.normalText,
        color: colors.text,
        textAlign: 'center',
    },
    metricUnitTable: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
    },
    metricRowCompact: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 4,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)',
    },
    metricLabelCompact: {
        flex: 1,
        fontSize: textSizes.normalText,
        color: colors.text,
        textTransform: 'capitalize',
    },
    metricAvgCompact: {
        flex: 1,
        fontSize: textSizes.normalText,
        color: colors.text,
        fontWeight: '600',
        textAlign: 'right',
    },
    metricUnitCompact: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
    },
    chipsRow: {
        flexDirection: 'row',
        gap: 8,
    },
    chip: {
        backgroundColor: colors.tileActive,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    chipDisabled: {
        opacity: 0.5,
    },
    chipText: {
        color: colors.text,
        fontSize: textSizes.smallText,
        fontWeight: 'bold',
    },
    graphContainer: {
        flex: 1,
        width: '100%',
        marginTop: 16,
    },
    confirmText: {
        fontSize: textSizes.normalText,
        color: colors.text,
        padding: 16,
        textAlign: 'center',
    },
    deleteConfirmWrapper: { // Added style for delete confirmation wrapper
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.4)',
        borderRadius: 8,
        overflow: 'hidden',
    },
});