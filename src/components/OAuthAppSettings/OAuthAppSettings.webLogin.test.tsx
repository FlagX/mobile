import React from 'react';
import { NativeModules, Platform, TouchableOpacity } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import InAppBrowser from 'react-native-inappbrowser-reborn';
import { OAuthAppSettings } from './OAuthAppSettings';

const mockConnect = jest.fn().mockResolvedValue(true);

jest.mock('incyclist-services', () => ({
    useAppsService: () => ({
        openAppSettings: jest.fn().mockReturnValue({ isConnected: false, operations: [] }),
        connect: (...args: unknown[]) => mockConnect(...args),
        disconnect: jest.fn(),
        enableOperation: jest.fn().mockReturnValue([]),
    }),
}));

jest.mock('../AppSettingsView', () => ({
    AppSettingsView: ({ connectButton }: { connectButton: () => React.ReactNode }) => connectButton(),
}));

jest.mock('../../assets/btn_strava_connectwith_orange.svg', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('../../bindings/nativeCapabilities', () => ({
    isDeviceFeatureAvailable: (name: string) => name !== 'web-browser',
}));

describe('OAuthAppSettings - login page inside the app (TV without a usable browser)', () => {
    const open = jest.fn();

    beforeEach(() => {
        NativeModules.WebLogin = { open };
    });

    afterEach(() => {
        delete NativeModules.WebLogin;
        jest.clearAllMocks();
    });

    const press = async () => {
        const { UNSAFE_getByType } = render(<OAuthAppSettings appKey='strava' name='Strava' />);
        fireEvent.press(UNSAFE_getByType(TouchableOpacity));
        await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(false));
        return UNSAFE_getByType(TouchableOpacity);
    };

    const answer = (query: (state: string) => string) =>
        open.mockImplementation(async (url: string) => ({
            type: 'success',
            url: `incyclist://oauth/callback?${query(new URL(url).searchParams.get('state') as string)}`,
        }));

    it('connects with the tokens of the redirect', async () => {
        answer((state) => `accesstoken=at&refreshtoken=rt&id=42&state=${state}`);
        await press();

        expect(open.mock.calls[0][0]).toMatch(/^https:\/\/auth\.incyclist\.com\/strava\?/);
        expect(open.mock.calls[0][1]).toBe('incyclist://oauth/callback');
        expect(mockConnect).toHaveBeenCalledWith('strava', expect.objectContaining({ accesstoken: 'at', refreshtoken: 'rt', id: '42' }));
        expect(InAppBrowser.openAuth).not.toHaveBeenCalled();
    });

    it('ignores a redirect with a different state', async () => {
        answer(() => 'accesstoken=at&state=other');
        await press();
        expect(mockConnect).not.toHaveBeenCalled();
    });

    it('does not connect when the user leaves the login page', async () => {
        open.mockResolvedValue({ type: 'cancel' });
        await press();
        expect(mockConnect).not.toHaveBeenCalled();
    });

    it('focuses the button on a TV only after it was used', async () => {
        const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        open.mockResolvedValue({ type: 'cancel' });

        const { UNSAFE_getByType, unmount } = render(<OAuthAppSettings appKey='strava' name='Strava' />);
        expect(UNSAFE_getByType(TouchableOpacity).props.hasTVPreferredFocus).toBe(false);
        unmount();

        const button = await press();
        expect(button.props.hasTVPreferredFocus).toBe(true);
        isTV.mockRestore();
    });
});
