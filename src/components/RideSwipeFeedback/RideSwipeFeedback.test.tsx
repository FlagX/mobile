import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { RideSwipeFeedback } from './RideSwipeFeedback';

jest.mock('../../hooks', () => ({
    useLogging: jest.fn(() => ({ logEvent: jest.fn(), logError: jest.fn() })),
}));

describe('RideSwipeFeedback', () => {
    it('renders nothing when not visible', () => {
        const { queryByText, toJSON } = render(<RideSwipeFeedback visible={false} message="+1%" />);
        expect(queryByText('+1%')).toBeNull();
        expect(toJSON()).toBeNull();
    });

    it('renders the message when visible', () => {
        const { getByText } = render(<RideSwipeFeedback visible={true} message="Step Forward ▶" />);
        expect(getByText('Step Forward ▶')).toBeTruthy();
    });

    it('shows no UNDO button without onUndo', () => {
        const { queryByText } = render(<RideSwipeFeedback visible={true} message="Skipped 2 steps" />);
        expect(queryByText('UNDO')).toBeNull();
    });

    it('shows an UNDO button that calls onUndo', () => {
        const onUndo = jest.fn();
        const { getByText } = render(<RideSwipeFeedback visible={true} message="Skipped 2 steps" onUndo={onUndo} />);
        fireEvent.press(getByText('UNDO'));
        expect(onUndo).toHaveBeenCalledTimes(1);
    });

    it('names the key that does the same on the UNDO button', () => {
        const { getByText } = render(<RideSwipeFeedback visible={true} message="+5 W" onUndo={jest.fn()} undoKey="Back" />);
        expect(getByText('UNDO (Back)')).toBeTruthy();
    });
});
