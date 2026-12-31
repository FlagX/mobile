import React, { useCallback, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, TouchableOpacity, Text, findNodeHandle } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { WorkoutListContentProps } from 'incyclist-services';
import { ListPageShell, TNavigationItem, WorkoutsTable } from '../../components';
import { Icon } from '../../components/Icon';
import { isDeviceFeatureAvailable } from '../../bindings/nativeCapabilities';
import { colors, textSizes } from '../../theme';
import { useLogging, useScreenLayout } from '../../hooks';

export interface WorkoutListViewProps {
    data: WorkoutListContentProps;
    onNavigate: (item: TNavigationItem) => void;
    onImport: () => void;
    onSelectGroup: (group: string | null) => void;
}

export const WorkoutListView = ({ data, onNavigate, onImport, onSelectGroup }: WorkoutListViewProps) => {
    const compact = useScreenLayout() === 'compact';
    const { logEvent } = useLogging('WorkoutListView');

    const handleImportPress = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'import-workouts', eventSource: 'user' });
        onImport();
    }, [logEvent, onImport]);

    // On a TV, "Import Workouts" sits beside the title, above the group filter's right end: the
    // nearest view in every direction from the filter is a tab of the navigation bar. Right from
    // the filter's last chip leads to it (nextFocusRight takes the view's tag).
    const [importTag, setImportTag] = useState<number | undefined>(undefined);
    const onImportRef = useCallback((node: React.ComponentRef<typeof TouchableOpacity> | null) => {
        setImportTag(node ? findNodeHandle(node) ?? undefined : undefined);
    }, []);

    return (
        <ListPageShell
            compact={compact}
            navSelected="workouts"
            onNavigate={onNavigate}
            title="WORKOUTS"
            headerRight={!data.loading && isDeviceFeatureAvailable('file-picker') && (
                <TouchableOpacity
                    ref={onImportRef}
                    style={styles.importButton}
                    onPress={handleImportPress}
                    activeOpacity={0.7}
                >
                    <Icon name="import-route" size={20} color={colors.buttonPrimary} />
                    <Text style={styles.importButtonText}>Import Workouts</Text>
                </TouchableOpacity>
            )}
        >
            {data.loading && data.isEmpty ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.tileActive} />
                </View>
            ) : (
                <WorkoutsTable
                    data={data}
                    compact={compact}
                    onSelectGroup={onSelectGroup}
                    groupsNextFocusRight={isTV() ? importTag : undefined}
                />
            )}
        </ListPageShell>
    );
};

const styles = StyleSheet.create({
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
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
