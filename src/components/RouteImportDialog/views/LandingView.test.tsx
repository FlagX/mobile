import React from 'react';
import { render } from '@testing-library/react-native';
import { LandingView } from './LandingView';

jest.mock('../../Icon', () => ({ Icon: () => null }));

const PROPS = {
    compact: false,
    onAddVideoRoute: jest.fn(),
    onAddRouteServer: jest.fn(),
    showVideoRouteOption: false,
};

describe('LandingView', () => {
    it('offers files and folders if the device can pick them', () => {
        const { getByText } = render(<LandingView {...PROPS} onAddGpx={jest.fn()} onSelectFolder={jest.fn()} />);
        expect(getByText('Add GPX')).toBeTruthy();
        expect(getByText('Import Video Library')).toBeTruthy();
    });

    it('leaves only what works without a file and folder picker', () => {
        const { queryByText, getByText } = render(<LandingView {...PROPS} />);
        expect(queryByText('Add GPX')).toBeNull();
        expect(queryByText('Import Video Library')).toBeNull();
        expect(getByText('Add Route Server')).toBeTruthy();
    });
});
