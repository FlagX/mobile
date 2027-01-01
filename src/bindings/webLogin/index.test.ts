import { NativeModules, Platform } from 'react-native';
import { needsWebLogin, openWebLogin } from '.';

const mockIsAvailable = jest.fn((_name: string) => false);
jest.mock('../nativeCapabilities', () => ({
    isDeviceFeatureAvailable: (name: string) => mockIsAvailable(name),
}));

describe('webLogin', () => {
    const open = jest.fn();

    beforeEach(() => {
        NativeModules.WebLogin = { open };
        mockIsAvailable.mockReturnValue(false);
    });

    afterEach(() => {
        delete NativeModules.WebLogin;
        jest.clearAllMocks();
    });

    it('is needed on a device without a usable browser', () => {
        expect(needsWebLogin()).toBe(true);
        expect(mockIsAvailable).toHaveBeenCalledWith('web-browser');
    });

    it('is not used on a phone or tablet with a browser', () => {
        mockIsAvailable.mockReturnValue(true);
        expect(needsWebLogin()).toBe(false);
    });

    it('is needed on every TV, also on one with a browser', () => {
        const tv = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        mockIsAvailable.mockReturnValue(true);
        expect(needsWebLogin()).toBe(true);

        delete NativeModules.WebLogin;
        expect(needsWebLogin()).toBe(false);
        tv.mockRestore();
    });

    it('is not used when the native app is too old for it', () => {
        delete NativeModules.WebLogin;
        expect(needsWebLogin()).toBe(false);
    });

    it('hands the page and the redirect address to the native app', async () => {
        open.mockResolvedValue({ type: 'cancel' });
        await expect(openWebLogin('https://auth', 'incyclist://oauth/callback')).resolves.toEqual({ type: 'cancel' });
        expect(open).toHaveBeenCalledWith('https://auth', 'incyclist://oauth/callback');
    });
});
