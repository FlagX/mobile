import React, { useCallback, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    TouchableOpacity,
    useWindowDimensions
} from 'react-native';
import { RoutePageDisplayProps, SearchFilter, IObserver } from 'incyclist-services';
import {
    ListPageShell,
    RoutesTable,
    FilterPanel,
    TNavigationItem,
    DownloadModalView,
    Dynamic,
    DownloadPill,
    RouteSourceExplainer,
} from '../../components';
import { getUnreachableComputers, MIN_HEIGHT_FOR_LONG_COPY } from '../../components/RouteSource/utils';
import { Icon } from '../../components/Icon'; 
import { colors, textSizes } from '../../theme';
import { useLogging } from '../../hooks';

interface RoutesPageViewProps extends RoutePageDisplayProps {
    onFilterToggle: () => void;
    onListRendered?: () => void;
    onNavigate: (item: TNavigationItem) => void;
    onImportClicked: () => void;
    onFilterChanged: (filters:SearchFilter)=>void;
    loading: boolean; 
    compact: boolean;
    showImportDialog: boolean;
    onImportClose: () => void;
    showDownloadModal: boolean;
    onDownloadPillPress: () => void;
    onDownloadModalClose: () => void;
    onDownloadStop: (routeId: string) => void;
    onDownloadRetry: (routeId: string) => void;
    onDownloadDelete: (routeId: string) => void;
    onDownloadKeepInstead: (routeId: string) => void;
    downloadObserver?: IObserver;
    /** first render, before the page service has provided the filters */
    initializing?: boolean;
}

// the explainer line stays dismissed until the app is started again, also when the page is left and reopened
let explainerDismissed = false;

export const RoutesPageView = (props: RoutesPageViewProps) => {
    const {
        loading, 
        synchronizing,
        routes,
        filters,
        filterOptions,
        filterVisible,
        onFilterChanged,
        onFilterToggle,
        onListRendered,
        onImportClicked,
        onNavigate,
        compact,
        onDownloadPillPress,
        showDownloadModal,
        onDownloadModalClose,
        onDownloadStop,
        onDownloadRetry,
        onDownloadDelete,
        onDownloadKeepInstead,
        downloadObserver,
        initializing = false,
    } = props;

    const { logEvent, logError } = useLogging('RoutesPageView');
    const { height } = useWindowDimensions();
    const [dismissed, setDismissed] = useState(explainerDismissed);

    // names of the computers that the listed routes need and that can not be reached; empty (and
    // so no line) as soon as they can
    const unreachableComputers = useMemo(() => {
        try {
            return getUnreachableComputers(routes);
        }
        catch (err: any) {
            logError(err, 'RoutesPageView.unreachableComputers');
            return [];
        }
    }, [routes, logError]);
    const explainerFits = !compact || height >= MIN_HEIGHT_FOR_LONG_COPY;

    const handleExplainerDismiss = useCallback(() => {
        try {
            logEvent({ message: 'button clicked', button: 'dismiss-route-source-explainer', eventSource: 'user' });
            explainerDismissed = true;
            setDismissed(true);
        }
        catch (err: any) {
            logError(err, 'RoutesPageView.handleExplainerDismiss');
        }
    }, [logEvent, logError]);

    const handleDownloadPillPress = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'download-pill', eventSource: 'user' });
        onDownloadPillPress();
    }, [logEvent, onDownloadPillPress]);

    const handleImportPress = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'import-route', eventSource: 'user' });
        onImportClicked();
    }, [logEvent, onImportClicked]);

    return (
        <ListPageShell
            compact={compact}
            navSelected="routes"
            onNavigate={onNavigate}
            title="ROUTES"
            headerLeft={synchronizing && (
                <ActivityIndicator
                    size="small"
                    color={colors.text}
                    style={styles.syncSpinner}
                />
            )}
            headerRight={
                <>
                    {downloadObserver && (
                        <>
                            <Dynamic
                                observer={downloadObserver}
                                event="download-update"
                                prop="activeDownloadCount"
                                transform={(data: any) => data.count}
                            >
                                <DownloadPill
                                    activeDownloadCount={0}
                                    onPress={handleDownloadPillPress}
                                />
                            </Dynamic>

                            <Dynamic
                                observer={downloadObserver}
                                event="download-update"
                                prop="rows"
                                transform={(data: any) => data.rows}
                            >
                                <DownloadModalView
                                    rows={[]}
                                    visible={showDownloadModal}
                                    compact={compact}
                                    onStop={onDownloadStop}
                                    onRetry={onDownloadRetry}
                                    onDelete={onDownloadDelete}
                                    onKeepInstead={onDownloadKeepInstead}
                                    onClose={onDownloadModalClose}
                                    nested={false}
                                />
                            </Dynamic>
                        </>
                    )}
                    {!loading && (
                        <TouchableOpacity
                            style={styles.importButton}
                            onPress={handleImportPress}
                            activeOpacity={0.7}
                        >
                            <Icon name="import-route" size={20} color={colors.buttonPrimary} />
                            <Text style={styles.importButtonText}>Import Routes</Text>
                        </TouchableOpacity>
                    )}
                </>
            }
            belowHeader={
                <View style={styles.filterArea}>
                    {/* it takes over the filters once, when it is mounted: with the initial, empty ones
                        the saved filters would be lost */}
                    {!initializing && (
                        <FilterPanel
                            filters={filters}
                            options={filterOptions!}
                            visible={filterVisible}
                            compact={compact}
                            onFilterChanged={onFilterChanged}
                            onToggle={onFilterToggle}
                            resultCount={routes?.length ?? 0}
                        />
                    )}
                    {!dismissed && explainerFits && (
                        <RouteSourceExplainer computerNames={unreachableComputers} onDismiss={handleExplainerDismiss} />
                    )}
                </View>
            }
        >
            {loading && routes?.length === 0 ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.tileActive} />
                </View>
            ) : (
                <RoutesTable
                    routes={routes!}
                    onRendered={onListRendered}
                />
            )}
        </ListPageShell>
    );
};

const styles = StyleSheet.create({
    syncSpinner: { marginRight: 10 },

    importButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.buttonPrimary,
    },
    importButtonText: {
        color: colors.buttonPrimary,
        fontSize: textSizes.normalText,
        fontWeight: '500',
    },
    filterArea: {
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
});