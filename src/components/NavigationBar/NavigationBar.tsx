import React, { useState, useCallback, useMemo } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { NavigationBarProps, TNavigationItem } from './types';
import { NavigationBarView } from './NavigationBarView';
import { NavigationBarViewCompact } from './NavigationBarViewCompact';
import { UserSettings } from '../UserSettings';
import { SettingsSlideIn, SettingsSectionItem } from '../SettingsSlideIn';
import { SupportSettings } from '../SupportSettings';
import { SettingsPlaceholder } from '../SettingsPlaceholder';
import { GearSettings } from '../GearSettings';
import { RideSettings } from '../RideSettings';
import { AppsDialog } from '../AppsDialog';
import { RoutesSettings } from '../RoutesSettings';
import { useScreenLayout } from '../../hooks/render/useScreenLayout';
import { useLogging } from '../../hooks';

export const NavigationBar = (props: NavigationBarProps) => {
    const { selected, onClick, compact, disabled } = props;
    const screenLayout = useScreenLayout();
    const { height } = useWindowDimensions();

    const [showUserSettings, setShowUserSettings] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [showSupport, setShowSupport] = useState(false);
    const [showPlaceholder, setShowPlaceholder] = useState(false);
    const [showGear, setShowGear] = useState(false);
    const [showRideSettings, setShowRideSettings] = useState(false);
    const [showAppsDialog, setShowAppsDialog] = useState(false);
    const [showRoutes, setShowRoutes] = useState(false);
    // On a TV, the focus goes back to the settings icon once the settings slide-in has closed: it
    // was on one of the slide-in's rows, and Android moves it to the first item of the bar when
    // they are removed. Set when the slide-in opens, so the icon's preferred focus turns on (and
    // takes the focus) when it closes.
    const [settingsOpened, setSettingsOpened] = useState(false);

    const isCompact = screenLayout === 'compact';
    const verticalNavWidth = compact ? 70 : 150;
    const verticalIconSize = compact ? 32 : Math.min(height / 16, 64);
    const showExitIcon = Platform.OS === 'android';
    const { logEvent } = useLogging('NavigationBar');

    const handleOnClick = useCallback((item: TNavigationItem) => {
        logEvent({message:'item selected',item , eventSource:'user' })


        if (item === 'user') {
            setShowUserSettings(true);
        } else if (item === 'settings') {
            setSettingsOpened(true);
            setShowSettings(prev => {
                if (prev) {
                    setShowAppsDialog(false);
                    setShowRoutes(false);
                }
                return !prev;
            });
        } else {
            onClick(item);
        }
    }, [logEvent, onClick]);

    const handleSectionPress = useCallback((label: string) => {
        switch (label) {
            case 'Apps':
                setShowAppsDialog(true);
                break;
            case 'Routes':
                setShowRoutes(true);
                break;
            case 'Support':
                setShowSettings(false);
                setShowSupport(true);
                break;
            case 'Gear':
                setShowSettings(false);
                setShowGear(true);
                break;
            case 'Ride':
                setShowSettings(false);
                setShowRideSettings(true);
                break;
            default:
                setShowSettings(false);
                setShowPlaceholder(true);
                break;
        }
    }, []);

    const handleUserSettingsClose = useCallback(() => setShowUserSettings(false), []);

    const handleSettingsClose = useCallback(() => {
        setShowSettings(false);
        setShowAppsDialog(false);
        setShowRoutes(false);
    }, []);

    const handleSupportClose = useCallback(() => setShowSupport(false), []);
    const handlePlaceholderClose = useCallback(() => setShowPlaceholder(false), []);
    const handleGearClose = useCallback(() => setShowGear(false), []);
    const handleRideSettingsClose = useCallback(() => setShowRideSettings(false), []);

    const sections: SettingsSectionItem[] = useMemo(
        () => [
            { label: 'Gear', onPress: () => handleSectionPress('Gear') },
            { label: 'Ride', onPress: () => handleSectionPress('Ride') },
            { label: 'Routes', onPress: () => handleSectionPress('Routes') },
            { label: 'Apps', onPress: () => handleSectionPress('Apps') },
            { label: 'Support', onPress: () => handleSectionPress('Support') },
        ],
        [handleSectionPress]
    );

    return (
        <>
            {isCompact ? (
                <NavigationBarViewCompact
                    selected={selected}
                    onClick={handleOnClick}
                    showExit={showExitIcon}
                    disabled={disabled}
                    focusItem={settingsOpened && !showSettings ? 'settings' : undefined}
                    // ListPageShell's navColumnCompact wrapper gives this a definite height -
                    // stretch to fill it rather than sizing to intrinsic content, which used to
                    // leave unfilled transparent space below the visible bar.
                    style={{ flex: 1 }}
                />
            ) : (
                <NavigationBarView
                    selected={selected}
                    onClick={handleOnClick}
                    compact={compact}
                    disabled={disabled}
                    iconSize={verticalIconSize}
                    navWidth={verticalNavWidth}
                    showExit={showExitIcon}
                />
            )}
            {showUserSettings && <UserSettings onClose={handleUserSettingsClose} />}
            <SettingsSlideIn
                visible={showSettings}
                sections={sections}
                onClose={handleSettingsClose}
                onSectionPress={handleSectionPress}
            />
            {showSupport && <SupportSettings onClose={handleSupportClose} />}
            {showPlaceholder && <SettingsPlaceholder onClose={handlePlaceholderClose} />}
            {showRideSettings && <RideSettings onClose={handleRideSettingsClose} />}
            {showGear && <GearSettings onClose={handleGearClose} />}
            <AppsDialog
                visible={showAppsDialog}
                onClose={handleSettingsClose}
            />
            {showRoutes && <RoutesSettings onClose={handleSettingsClose} />}
        </>
    );
};
