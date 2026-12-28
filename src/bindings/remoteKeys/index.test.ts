import { NativeModules, Platform } from 'react-native';
import { hasRemoteKeys } from './index';

describe('hasRemoteKeys', () => {
    const setup = (isTV: boolean, module?: object) => {
        jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(isTV);
        NativeModules.RemoteKeys = module;
    };

    afterEach(() => {
        jest.restoreAllMocks();
        delete NativeModules.RemoteKeys;
    });

    it('is true on a TV with the native module', () => {
        setup(true, { setCaptureDirectionKeys: jest.fn() });
        expect(hasRemoteKeys()).toBe(true);
    });

    it('is false on a TV with an older binary, where the keys do nothing', () => {
        setup(true);
        expect(hasRemoteKeys()).toBe(false);
    });

    it('is false on a phone or tablet, which has the module as well', () => {
        setup(false, { setCaptureDirectionKeys: jest.fn() });
        expect(hasRemoteKeys()).toBe(false);
    });
});
