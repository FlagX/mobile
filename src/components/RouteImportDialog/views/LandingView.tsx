import React, { useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, textSizes } from '../../../theme';
import { Icon } from '../../Icon';
import { IconName } from '../../Icon/types';
import { useLogging } from '../../../hooks';

const SHARING_HINT = 'Videos on your computer? ';
// Route Sharing offers the video routes of the desktop app, no other files
const NO_FILES_HINT = "Files can't be opened on this device. Add your video routes to Incyclist on your computer and ride them here: ";

interface LandingViewProps {
    compact: boolean;
    /** The tile is only shown if provided. */
    onAddGpx?: () => void;
    onAddVideoRoute: () => void;
    /** The tile is only shown if provided. */
    onSelectFolder?: () => void;
    /** Opens the route server add view. The tile is only shown if provided. */
    onAddRouteServer?: () => void;
    /** Opens Route Sharing. The link is only shown if provided. */
    onUseRouteSharing?: () => void;
    /** Whether the "Add Video Route" option tile should be shown - driven by the
     * VIDEO_ROUTE feature toggle (and platform support) in the parent smart component. */
    showVideoRouteOption: boolean;
}

const OptionTile = ({ 
    icon, 
    title, 
    subtitle, 
    onPress, 
    compact 
}: { 
    icon: IconName; 
    title: string; 
    subtitle: string; 
    onPress: () => void; 
    compact: boolean;
}) => {
    return (
        <TouchableOpacity 
            style={[styles.tile, compact && styles.tileCompact]} 
            onPress={onPress}
        >
            <View style={styles.iconContainer}>
                <Icon name={icon} size={compact ? 24 : 32} color={colors.icon} />
            </View>
            <View style={styles.textContainer}>
                <Text style={[styles.tileTitle, compact && styles.tileTitleCompact]}>{title}</Text>
                <Text style={[styles.tileSubtitle, compact && styles.tileSubtitleCompact]}>{subtitle}</Text>
            </View>
        </TouchableOpacity>
    );
};

export const LandingView = ({
    compact,
    onAddGpx,
    onAddVideoRoute,
    onSelectFolder,
    onAddRouteServer,
    onUseRouteSharing,
    showVideoRouteOption,
}: LandingViewProps) => {
    const { logEvent } = useLogging('LandingView');

    const handleAddGpx = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'add-gpx', eventSource: 'user' });
        onAddGpx?.();
    }, [logEvent, onAddGpx]);

    const handleAddVideoRoute = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'add-video-route', eventSource: 'user' });
        onAddVideoRoute();
    }, [logEvent, onAddVideoRoute]);

    const handleSelectFolder = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'import-library', eventSource: 'user' });
        onSelectFolder?.();
    }, [logEvent, onSelectFolder]);

    const handleAddRouteServer = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'add-route-server', eventSource: 'user' });
        onAddRouteServer?.();
    }, [logEvent, onAddRouteServer]);

    const handleUseRouteSharing = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'use-route-sharing', eventSource: 'user' });
        onUseRouteSharing?.();
    }, [logEvent, onUseRouteSharing]);

    const canImportFiles = !!onAddGpx || !!onSelectFolder;
    const sharingHint = canImportFiles ? SHARING_HINT : NO_FILES_HINT;

    return (
        <View style={[styles.container, compact && styles.containerCompact]}>
            <View style={styles.optionsContainer}>
                {onAddGpx && (
                    <OptionTile
                        icon='plus'
                        title='Add GPX'
                        subtitle='Individual route file'
                        onPress={handleAddGpx}
                        compact={compact}
                    />
                )}
                {showVideoRouteOption && (
                    <OptionTile
                        icon='plus'
                        title='Add Video Route'
                        subtitle='EPM, RLV or XML file'
                        onPress={handleAddVideoRoute}
                        compact={compact}
                    />
                )}
                {onSelectFolder && (
                    <OptionTile
                        icon='import-route'
                        title='Import Video Library'
                        subtitle='Scan folder for videos'
                        onPress={handleSelectFolder}
                        compact={compact}
                    />
                )}
                {onAddRouteServer && (
                    <OptionTile
                        icon='plus'
                        title='Add Route Server'
                        subtitle='Collections from other riders'
                        onPress={handleAddRouteServer}
                        compact={compact}
                    />
                )}
                {onUseRouteSharing && (
                    <Text style={styles.linkLine}>
                        {sharingHint}
                        <Text
                            style={styles.link}
                            onPress={handleUseRouteSharing}
                            accessibilityRole="link"
                        >
                            Use Route Sharing
                        </Text>
                    </Text>
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 20,
        flex: 1,
    },
    containerCompact: {
        padding: 10,
    },
    optionsContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    tile: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.listItemBackground,
        borderRadius: 8,
        padding: 16,
        marginVertical: 8,
    },
    tileCompact: {
        padding: 12,
        marginVertical: 4,
    },
    iconContainer: {
        marginRight: 16,
        width: 40,
        alignItems: 'center',
    },
    textContainer: {
        flex: 1,
    },
    tileTitle: {
        fontSize: textSizes.listEntry,
        color: colors.text,
        fontWeight: '700',
    },
    tileTitleCompact: {
        fontSize: textSizes.normalText,
    },
    tileSubtitle: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
        marginTop: 2,
    },
    tileSubtitleCompact: {
        fontSize: textSizes.smallText,
    },
    linkLine: {
        fontSize: textSizes.smallText,
        color: colors.disabled,
        textAlign: 'center',
        marginTop: 12,
    },
    link: {
        color: colors.link,
        fontWeight: '700',
    },
});