import React from 'react';
import { Linking } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { SupportSettings } from './SupportSettings';
import { QrCode } from '../QrCode';
import { SUPPORT_TV_PROPS, SUPPORT_WEBSITE_PROPS } from './SupportSettings.mock';

const mockService = {
    open: jest.fn(),
    close: jest.fn(),
    getDisplayProps: jest.fn(),
    onLinkClicked: jest.fn(),
    onEmailOpenResult: jest.fn(),
};
jest.mock('incyclist-services', () => ({ useSupportSettingsDisplay: () => mockService }));
jest.mock('../../hooks', () => ({
    useLogging: () => ({ logEvent: jest.fn(), logError: jest.fn() }),
    useUnmountEffect: jest.fn(),
    useScreenLayout: () => 'compact',
}));

describe('SupportSettings', () => {
    let openURL: jest.SpyInstance;
    beforeEach(() => {
        jest.clearAllMocks();
        openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    });
    afterEach(() => openURL.mockRestore());

    it.each(['strava', 'slack', 'email'])('on a TV, shows a QR code for %s instead of opening it', (id) => {
        mockService.getDisplayProps.mockReturnValue(SUPPORT_TV_PROPS);
        const link = SUPPORT_TV_PROPS.helpLinks.find(l => l.id === id)!;
        const { getByText, UNSAFE_getByType, UNSAFE_queryByType, getAllByText } = render(<SupportSettings onClose={jest.fn()} />);
        fireEvent.press(getByText(link.shortLabel));
        expect(mockService.onLinkClicked).toHaveBeenCalledWith(id);
        expect(UNSAFE_getByType(QrCode).props.value).toBe(link.url);
        expect(getByText(link.addressText!)).toBeTruthy();
        expect(openURL).not.toHaveBeenCalled();
        expect(mockService.onEmailOpenResult).not.toHaveBeenCalled();
        const close = getAllByText('Close');
        fireEvent.press(close[close.length - 1]);
        expect(UNSAFE_queryByType(QrCode)).toBeNull();
    });

    it('opens the link elsewhere', () => {
        mockService.getDisplayProps.mockReturnValue(SUPPORT_WEBSITE_PROPS);
        const link = SUPPORT_WEBSITE_PROPS.helpLinks[0];
        const { getByText, UNSAFE_queryByType } = render(<SupportSettings onClose={jest.fn()} />);
        fireEvent.press(getByText(link.shortLabel));
        expect(openURL).toHaveBeenCalledWith(link.url);
        expect(UNSAFE_queryByType(QrCode)).toBeNull();
    });
});
