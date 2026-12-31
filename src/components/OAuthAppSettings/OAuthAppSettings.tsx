import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import InAppBrowser from 'react-native-inappbrowser-reborn';
import { useAppsService } from 'incyclist-services';
import type { AppsOperation } from 'incyclist-services';
import { AppSettingsView } from '../AppSettingsView';
import type { OperationConfig } from '../OperationsSelector/types';
import { isDeviceFeatureAvailable } from '../../bindings/nativeCapabilities';
import { needsWebLogin, openWebLogin } from '../../bindings/webLogin';
import { useLogging } from '../../hooks';
import { colors } from '../../theme/colors';
import { textSizes } from '../../theme/textSizes';
import StravaConnectSvg from '../../assets/btn_strava_connectwith_orange.svg';
import type { OAuthAppSettingsProps } from './types';

const OAUTH_BASE = 'https://auth.incyclist.com';
const REDIRECT_URI = 'incyclist://oauth/callback';

const OAuthAppSettings = ({ appKey, name, onBack }: OAuthAppSettingsProps) => {
    const service = useAppsService();
    const { logEvent, logError } = useLogging('OAuthAppSettings');

    const [isConnected, setIsConnected] = useState<boolean>(false);
    const [isConnecting, setIsConnecting] = useState<boolean>(false);
    const [operations, setOperations] = useState<OperationConfig[]>([]);
    // connecting and disconnecting replace the pressed button: on a TV, the new one takes over the focus
    const [focusButton, setFocusButton] = useState<boolean>(false);

    const refInitialized = useRef<boolean>(false);
    const refStateParam = useRef<string>('');
    const refConnecting = useRef<boolean>(false);

    useEffect(() => {
        if (refInitialized.current || !service) return;
        refInitialized.current = true;

        const state = service.openAppSettings(appKey);
        if (state) {
            setIsConnected(state.isConnected ?? false);
            setOperations((state.operations as OperationConfig[]) ?? []);
        }
    }, [service, appKey]);

    const onConnect = useCallback(async () => {
        if (!service || refConnecting.current) return;
        refConnecting.current = true;

        const stateParam = Math.random().toString(36).substring(2);
        refStateParam.current = stateParam;

        logEvent({ message: 'button clicked', button:`connect  ${appKey}`, eventSource: 'user' });
        setFocusButton(true);
        setIsConnecting(true);

        const url = `${OAUTH_BASE}/${appKey}?sid=${encodeURIComponent(REDIRECT_URI)}&state=${stateParam}`;

        try {
            const inApp = needsWebLogin();
            if (!inApp && !(await InAppBrowser.isAvailable())) {
                // Fallback: open system browser, user must return manually
                await Linking.openURL(url);
                setIsConnecting(false);
                return;
            }

            const result = inApp ? await openWebLogin(url, REDIRECT_URI) : await InAppBrowser.openAuth(url, REDIRECT_URI, {
                showTitle: false,
                enableUrlBarHiding: true,
                enableDefaultShare: false,
                forceCloseOnRedirection: false,
                headers: { 'stateKey': stateParam },
            });

            if (result.type === 'cancel') {
                logEvent({ message: 'oauth cancelled by user', appKey });
                return;
            }

            else if (result.type !== 'success' ) {
                logEvent({ 
                    message: 'oauth callback received', 
                    appKey, 
                    resultType: result.type,                
                    fullResult: JSON.stringify(result)
                });
                return;
            }

            const callbackUrl = result.url as string;
            const parsed = new URL(callbackUrl.replace('incyclist://', 'https://incyclist'));
            const returnedState = parsed.searchParams.get('state');

            if (returnedState !== refStateParam.current) {
                logEvent({ message: 'oauth state mismatch', appKey });
                return;
            }

            const error = parsed.searchParams.get('error');
            if (error) {
                logEvent({ message: 'oauth connect failed', appKey, error });
                return;
            }

            const credentials = {
                accesstoken: parsed.searchParams.get('accesstoken'),
                refreshtoken: parsed.searchParams.get('refreshtoken'),
                id: parsed.searchParams.get('id'),
                // same contract for all apps: whatever the auth-server provides is passed on, services handles the formats
                expiration: parsed.searchParams.get('expiration'),
                // TrainingPeaks: the User-Agent that the auth-server uses is also used for the requests of the app
                useragent: parsed.searchParams.get('useragent'),
            };

            await service.connect(appKey, credentials);
            logEvent({ message: 'oauth connect success', appKey });

            const refreshed = service.openAppSettings(appKey);
            if (refreshed) {
                setIsConnected(refreshed.isConnected ?? false);
                setOperations((refreshed.operations as OperationConfig[]) ?? []);
            }
        } catch (err) {
            logError(err as Error, 'onConnect');
        } finally {
            refConnecting.current = false;
            setIsConnecting(false);
        }
    }, [service, appKey, logEvent, logError]);

    const onDisconnect = useCallback(() => {

        logEvent({ message: 'button clicked', button:`disconnect  ${appKey}`, eventSource: 'user' });

        if (!service) return;
        service.disconnect(appKey);
        setFocusButton(true);
        setIsConnected(false);
        setOperations([]);
    }, [logEvent, appKey, service]);

    const onOperationsChanged = useCallback(
        (operation: AppsOperation, enabled: boolean) => {
            if (!service) return;
            const updated = service.enableOperation(appKey, operation, enabled);
            setOperations((updated as OperationConfig[]) ?? []);
        },
        [service, appKey],
    );

    const stravaConnectButton = useCallback(
        () => (
            <TouchableOpacity onPress={onConnect} disabled={isConnecting} hasTVPreferredFocus={isTV() && focusButton}>
                <StravaConnectSvg />
            </TouchableOpacity>
        ),
        [onConnect, isConnecting, focusButton],
    );

    const title = name ?? appKey;

    const genericConnectButton = useCallback(
        () => (
            <TouchableOpacity
                onPress={onConnect}
                disabled={isConnecting}
                hasTVPreferredFocus={isTV() && focusButton}
                style={styles.connectButton}
            >
                <Text style={styles.connectButtonText}>{`Connect with ${title}`}</Text>
            </TouchableOpacity>
        ),
        [onConnect, isConnecting, focusButton, title],
    );

    const noBrowserHint = useCallback(
        () => (
            <Text style={styles.noBrowser}>
                {`Connecting with ${title} needs a web browser that other apps can open. This TV doesn't have one.`}
            </Text>
        ),
        [title],
    );

    // Strava requires its official "Connect with Strava" button
    const loginButton = appKey === 'strava' ? stravaConnectButton : genericConnectButton;
    const connectButton = isDeviceFeatureAvailable('web-browser') || needsWebLogin() ? loginButton : noBrowserHint;

    return (
        <AppSettingsView
            title={title}
            isConnected={isConnected}
            isConnecting={isConnecting}
            connectButton={connectButton}
            operations={operations}
            onDisconnect={onDisconnect}
            onOperationsChanged={onOperationsChanged}
            onBack={onBack}
            focusButton={focusButton}
        />
    );
};

const styles = StyleSheet.create({
    connectButton: {
        backgroundColor: colors.buttonPrimary,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 4,
        alignItems: 'center',
    },
    noBrowser: {
        color: colors.text,
        fontSize: textSizes.normalText,
        textAlign: 'center',
    },
    connectButtonText: {
        color: colors.text,
        fontSize: textSizes.normalText,
        fontWeight: '600',
    },
});

export { OAuthAppSettings };