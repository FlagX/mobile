import React from 'react';
import { render } from '@testing-library/react-native';
import { RideMenuButton } from './RideMenuButton';
import * as remoteKeys from '../../../bindings/remoteKeys';

const mockButton = jest.fn();
jest.mock('../../../components', () => ({
    Button: (props: any) => {
        mockButton(props);
        return null;
    },
}));

describe('RideMenuButton', () => {
    const show = (isTV: boolean, menuOpen: boolean) => {
        jest.spyOn(remoteKeys, 'hasRemoteKeys').mockReturnValue(isTV);
        render(<RideMenuButton onPress={jest.fn()} menuOpen={menuOpen} />);
        return mockButton.mock.lastCall[0];
    };

    afterEach(() => jest.restoreAllMocks());

    it('names the key on a TV and leaves the focus to the open menu', () => {
        expect(show(true, false)).toMatchObject({ label: 'Menu (OK)', focusable: undefined });
        expect(show(true, true).focusable).toBe(false);
    });

    it('stays as it is on phones and tablets', () => {
        expect(show(false, true)).toMatchObject({ label: 'Menu', focusable: undefined });
    });
});
