import {
    AppState,
    Platform,
    StatusBar,
    useColorScheme,
    useWindowDimensions,
    LogBox,
    StyleSheet,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TvSafeArea } from './components/TvSafeArea';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PropsWithChildren, ReactElement, useCallback, useEffect, useRef, useState } from 'react';
import { AppFeatures, IncyclistBindings, initLocalLinkClient, initRouteSharingClient } from 'incyclist-services';
import { ApiConfiguration, notifySessionAppState, useIncyclist } from './services';
import { initBindings } from './bindings/factory';
import app from '../app.json';
import { useLogging, useUnmountEffect } from './hooks';
import { LoadingScreen } from './pages/LoadingScreen/LoadingScreen';
import { getBleBinding } from './bindings/ble';
import { MobileDownloadManager } from './bindings/download';
import { RootNavigator } from './pages/RootNavigator';
import { logDeviceInfo } from './utils/deviceInfo';
import { useOnlineStatusMonitoringInit } from './hooks/network/useOnlineStatusMonitoring';
import { useLocalLinkNetworkChange } from './hooks/network/useLocalLinkNetworkChange';
import { useExitOnBack } from './hooks/app/useExitOnBack';
import { MainPage } from './pages/MainPage/MainPage';
import { NavigationBar } from '@zoontek/react-native-navigation-bar';
import { SecretsStatus } from './bindings/secret/types';
import { getMessageQueueBinding  } from './bindings/mq';
import { getAppVersion, isProdVariant } from './bindings/appInfo';
import { getUserSettingsBinding } from './bindings/user-settings';
import { getSystemVersion, getTotalMemory, isEmulator } from 'react-native-device-info';

LogBox.ignoreLogs(['new NativeEventEmitter()']);
let lastState = AppState.currentState;
let mountedBefore = false;

interface AppProps {
    secretsStatus?: SecretsStatus;
}

const DeviceInfoLogger = ({ children }: PropsWithChildren<{}>): ReactElement => {
    const refLogged = useRef(false);
    let { width, height, scale, fontScale } = useWindowDimensions();

    width = Math.floor(width);
    height = Math.floor(height);
    scale = Math.round(scale * 10) / 10;
    fontScale = Math.round(fontScale * 10) / 10;

    useEffect(() => {
        if (refLogged.current) return;

        if (width !== undefined && height !== undefined) {
            logDeviceInfo({ width, height, scale, fontScale });
            refLogged.current = true;
        }
    }, [fontScale, height, scale, width]);

    return <>{children}</>;
};

export const App = ({ secretsStatus }: AppProps) => {
    const isDarkMode = useColorScheme() === 'dark';
    const service = useIncyclist({ secretsStatus });
    const ble = getBleBinding();
    const [initialized, setInitialized] = useState<boolean>(false);

    const { logError, logEvent } = useLogging('Incyclist');

    const { stopMonitoring } = useOnlineStatusMonitoringInit();
    const refStopMonitoring = useRef<() => void>(stopMonitoring);
    useLocalLinkNetworkChange();

    useEffect(() => {
        const onResume = () => {
            ble.initializeAuthorization();
            service.onAppResume();
        };

        // Android can recreate the activity without a new process: this mounts again after the app
        // went to the background, and no event says that it is active
        if (mountedBefore && lastState !== 'active' && AppState.currentState === 'active') {
            logEvent({ message: 'AppState changed', from: lastState, to: 'active', reason: 'activity recreated' });
            lastState = 'active';
            notifySessionAppState('active');
            onResume();
        }
        mountedBefore = true;

        const sub = AppState.addEventListener('change', nextState => {
            // raw transition, logged unconditionally (unlike onAppPause/onAppResume below,
            // which only fire on a boundary crossing to/from 'active') — kept for diagnosing
            // page/session state changes that happen while the app is backgrounded
            logEvent({ message: 'AppState changed', from: lastState, to: nextState });

            // records the state and flushes the log queue when leaving the foreground, so the
            // transition is not lost to the batching interval if the process is killed next
            notifySessionAppState(nextState);

            if (lastState === 'active' && nextState !== 'active') {
                service.onAppPause()
            }

            if (lastState !== 'active' && nextState === 'active') {
                onResume();
            }

            lastState = nextState;
        });

        return () => sub.remove();
    }, [service, ble, logEvent]);

    const onAppExit = useCallback(() => service.onAppExit(), [service]);
    useExitOnBack({ onAppExit, logEvent });

    useEffect(() => {
        if (initialized) return;

        logEvent({ message: 'Initializing App' });

        const features: AppFeatures = {
            interfaces: ['wifi', 'ble'],
            ble: '*',
            wifi: '*',
        };

        const init = async () => {
            try {
                const bindings = await initBindings();
                service.setBindings(bindings as IncyclistBindings);

                getMessageQueueBinding().connect()

                // The launch recovers interrupted downloads right after loading the routes, so the
                // ones the system carried on with have to be known by then. Never throws, and gives
                // up waiting after a few seconds.
                await (bindings.downloadManager as MobileDownloadManager | undefined)?.restoreDownloads();

                const uiVersion = bindings.appInfo?.getUIVersion() ?? app.bundleVersion;
                await service.onAppLaunch('mobile', uiVersion, features);

                // Route Sharing: both stay inert unless BRIDGE_MODE is on and the platform is supported.
                // The link client has to be loaded first: the route sharing client subscribes to it.
                // A failure here must never keep the app from starting.
                try {
                    await initLocalLinkClient();
                    await initRouteSharingClient();
                }
                catch (err: any) {
                    logError(err, 'App.initRouteSharing');
                }

                // Ensure x-uuid is in API headers — initRestLogging may have run before
                // uuid was generated on first launch
                const uuid = getUserSettingsBinding().getValue('uuid', null);
                if (uuid && !ApiConfiguration.getInstance().getHeaders()['x-uuid']) {
                    ApiConfiguration.getInstance().addHeader('x-uuid', uuid);
                }
                
                logEvent({ message: 'Initializing App done', isProdVariant  });

                try {
                    const platform = Platform.OS
                    const emulator = await isEmulator()
                    const release = getSystemVersion()
                    const memBytes = await getTotalMemory()
                    const mem = Math.round(memBytes/1024/1024/1024) + ' GB'
        
                    logEvent( {message:'os info',platform,release,emulator, mem})
                    
                }
                catch {
                    // ignore
                }
                
                setInitialized(true);
            } catch (err: any) {
                logError(err, 'App.init');
            }
        };

        init();
    }, [initialized, logError, logEvent, service]);

    useUnmountEffect(() => {
        refStopMonitoring?.current();
    });

    if (!initialized) {
        
        return <LoadingScreen appVersion={getAppVersion()} bundleVersion={app.bundleVersion} statusMessage='connecting ...' />;
    }

    return (
        <GestureHandlerRootView style={styles.container}>
            <SafeAreaProvider>
                <StatusBar hidden={true} barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
                <NavigationBar hidden={true} />
                <TvSafeArea>
                    {initialized ? (
                        <DeviceInfoLogger>
                            <RootNavigator />
                        </DeviceInfoLogger>
                    ) : (
                        <MainPage />
                    )}
                </TvSafeArea>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
});