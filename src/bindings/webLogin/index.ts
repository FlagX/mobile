import { NativeModules } from 'react-native';
import { isTV } from '../appInfo/channel';
import { isDeviceFeatureAvailable } from '../nativeCapabilities';

/** same format as the result of InAppBrowser.openAuth() */
export interface WebLoginResult {
    type: 'success' | 'cancel';
    url?: string;
}

/**
 * Whether a login page has to be shown inside the app: on every TV, because Google's rules don't
 * allow a TV app to open a browser (quality guideline TV-WB), and wherever there is no browser that
 * apps can open. An older binary has no WebLogin module, there only a browser can show the page.
 */
export const needsWebLogin = (): boolean =>
    (isTV() || !isDeviceFeatureAvailable('web-browser')) && !!NativeModules?.WebLogin;

/** Shows the login page inside the app until it redirects to redirectUri or the user leaves it. */
export const openWebLogin = (url: string, redirectUri: string): Promise<WebLoginResult> =>
    NativeModules.WebLogin.open(url, redirectUri);
