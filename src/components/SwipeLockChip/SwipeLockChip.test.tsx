import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { SwipeLockChip } from './SwipeLockChip';
import * as remoteKeys from '../../bindings/remoteKeys';

jest.mock('../../hooks', () => ({
    useLogging: jest.fn(() => ({ logEvent: jest.fn(), logError: jest.fn() })),
}));

describe('SwipeLockChip', () => {
    it('shows the text on a tablet, including the detail', () => {
        const { getByText } = render(<SwipeLockChip compact={false} detail="Gear 12" onPress={jest.fn()} />);
        expect(getByText('Swipes locked (Gear 12)')).toBeTruthy();
    });

    it('is icon only on a phone', () => {
        const { queryByText, getByLabelText } = render(<SwipeLockChip compact={true} onPress={jest.fn()} />);
        expect(queryByText('Swipes locked')).toBeNull();
        expect(getByLabelText('Swipes locked')).toBeTruthy();
    });

    it('calls onPress when tapped', () => {
        const onPress = jest.fn();
        const { getByLabelText } = render(<SwipeLockChip compact={true} onPress={onPress} />);
        fireEvent.press(getByLabelText('Swipes locked'));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('is not shown on a TV, which has no swipes', () => {
        const isTV = jest.spyOn(remoteKeys, 'hasRemoteKeys').mockReturnValue(true);
        const { toJSON } = render(<SwipeLockChip compact={true} onPress={jest.fn()} />);
        expect(toJSON()).toBeNull();
        isTV.mockRestore();
    });
});
