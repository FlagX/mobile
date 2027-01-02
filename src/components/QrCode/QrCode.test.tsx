import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Path } from 'react-native-svg';
import { QrCode } from './QrCode';
import { QrCodeDialog } from './QrCodeDialog';
import { getQrCodePath, QUIET_ZONE } from './utils';

const URL = 'https://www.strava.com/clubs/1029407';

describe('getQrCodePath', () => {
    it('uses the smallest code that fits, plus the margin', () => {
        // version 1 has 21 modules, each further version 4 more
        expect(getQrCodePath('a').size).toBe(21 + 2 * QUIET_ZONE);
        expect((getQrCodePath(URL).size - 2 * QUIET_ZONE - 21) % 4).toBe(0);
    });

    it('starts with the top line of the finder pattern, inside the margin', () => {
        expect(getQrCodePath(URL).path.startsWith(`M${QUIET_ZONE} ${QUIET_ZONE}h7v1h-7z`)).toBe(true);
    });

    it('can hold a prefilled email', () => {
        expect(() => getQrCodePath(`mailto:support@incyclist.com?body=${'x'.repeat(800)}`)).not.toThrow();
    });
});

describe('QrCode', () => {
    it('draws the code of the value', () => {
        const { UNSAFE_getByType } = render(<QrCode value={URL} size={200} />);
        expect(UNSAFE_getByType(Path).props.d).toBe(getQrCodePath(URL).path);
    });
});

describe('QrCodeDialog', () => {
    it('shows the code of the url with the readable address, and closes', () => {
        const onClose = jest.fn();
        const { getByText, UNSAFE_getByType } = render(
            <QrCodeDialog title="Strava club" url={URL} addressText="strava.com/clubs/1029407" onClose={onClose} />
        );
        expect(getByText('Strava club')).toBeTruthy();
        expect(getByText('strava.com/clubs/1029407')).toBeTruthy();
        expect(UNSAFE_getByType(QrCode).props.value).toBe(URL);
        fireEvent.press(getByText('Close'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows the url without a readable address', () => {
        const { getByText } = render(<QrCodeDialog title="Strava" url={URL} onClose={jest.fn()} />);
        expect(getByText(URL)).toBeTruthy();
    });
});
