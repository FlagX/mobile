import { NativeModules } from 'react-native';
import { isDeviceFeatureAvailable } from '../nativeCapabilities';

/** same format as the result of InAppBrowser.openAuth() */
export interface WebLoginResult {
    type: 'success' | 'cancel';
    url?: string;
}

/**
 * Whether a login page has to be shown inside the app: only on a TV without a browser that apps can
 * open. An older binary has no WebLogin module, there the login stays unavailable.
 */
export const needsWebLogin = (): boolean =>
    !isDeviceFeatureAvailable('web-browser') && !!NativeModules?.WebLogin;

/** Shows the login page inside the app until it redirects to redirectUri or the user leaves it. */
export const openWebLogin = (url: string, redirectUri: string): Promise<WebLoginResult> =>
    NativeModules.WebLogin.open(url, redirectUri);
