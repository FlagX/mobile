import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainBackground } from '../MainBackground';
import { NavigationBar } from '../NavigationBar';
import { COMPACT_NAV_HEIGHT } from '../NavigationBar/NavigationBarViewCompact';
import { colors, textSizes } from '../../theme';
import { ListPageShellProps } from './types';

/**
 * Two-column page shell (nav sidebar + header + list area) shared by `WorkoutListView`,
 * `RoutesPage/View` and `ActivitiesPage/ActivitiesPageView` - extracted from a near-identical
 * copy in all three (FIXES_BACKLOG.md item #63 - SonarCloud duplication). Each page still owns
 * its own header content, any content between the header and the list, and - most
 * importantly - its own list-area loading/empty/data branching, since those differ enough
 * between the three that forcing them into the shell would just move the duplication rather
 * than remove it.
 */
export const ListPageShell = ({
    compact,
    navSelected,
    onNavigate,
    title,
    headerLeft,
    headerRight,
    belowHeader,
    children,
}: ListPageShellProps) => {
    // App is landscape-locked, so the notch sits on left/right (whichever edge the current
    // rotation puts it on) and the home indicator sits at the bottom.
    const { left, right } = useSafeAreaInsets();
    const sidePadding = { paddingLeft: left, paddingRight: right };
    // Nothing covers the bar on a TV, and its items are far enough from the edges: it keeps the full
    // width there, and only the content below has the margin.
    const fullWidthBar = isTV() && compact;

    return (
    <MainBackground>
        <View style={[
            styles.container,
            compact && styles.containerCompact,
            !fullWidthBar && sidePadding,
        ]}>
            <View style={[styles.navColumn, compact ? styles.navColumnCompact : styles.navColumnNormal]}>
                <NavigationBar
                    compact={compact}
                    selected={navSelected}
                    onClick={onNavigate}
                />
            </View>

            <View style={[styles.contentColumn, fullWidthBar && sidePadding]}>
                <View style={styles.header}>
                    <View style={styles.headerSide}>{headerLeft}</View>
                    <Text style={styles.headerTitle}>{title}</Text>
                    <View style={styles.headerSide}>{headerRight}</View>
                </View>

                {belowHeader}

                <View style={styles.listArea}>
                    {children}
                </View>
            </View>
        </View>
    </MainBackground>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
    },
    containerCompact: {
        flexDirection: 'column',
    },
    navColumn: {
        flexDirection: 'column',
        alignSelf: 'stretch',
    },
    navColumnNormal: {
        width: 150,
    },
    navColumnCompact: {
        height: COMPACT_NAV_HEIGHT,
        width: '100%',
    },
    contentColumn: {
        flex: 1,
        flexDirection: 'column',
        overflow: 'hidden',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    headerTitle: {
        color: colors.text,
        fontSize: textSizes.pageTitle,
        fontWeight: '700',
        textAlign: 'center',
    },
    headerSide: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    listArea: {
        flex: 1,
    },
});
