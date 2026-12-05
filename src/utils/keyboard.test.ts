import { Platform } from 'react-native';
import { editTextInPlace } from './keyboard';

describe('editTextInPlace', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    const givenAndroid = (apiLevel: number) => {
        jest.replaceProperty(Platform, 'OS', 'android');
        jest.spyOn(Platform, 'Version', 'get').mockReturnValue(apiLevel);
    };

    test('Android 11 and later: edits in place', () => {
        givenAndroid(30);
        expect(editTextInPlace()).toBe(true);
        givenAndroid(37);
        expect(editTextInPlace()).toBe(true);
    });

    // Below Android 11 it is not known whether a Dialog is told about the keyboard, which
    // editing in place relies on to keep the field visible
    test('below Android 11: keeps the full-screen keyboard mode', () => {
        givenAndroid(29);
        expect(editTextInPlace()).toBe(false);
    });

    test('iOS: edits in place (the setting only applies to Android)', () => {
        jest.replaceProperty(Platform, 'OS', 'ios');
        expect(editTextInPlace()).toBe(true);
    });
});
