import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import DeviceEntry from './DeviceEntry';

const baseProps = {
    deviceName: 'Tacx Neo',
    value: 100,
    interface: 'ble',
    isSelected: false,
    onClick: jest.fn(),
    onDelete: jest.fn(),
};

describe('DeviceEntry', () => {
    it('renders without crashing', () => {
        const { toJSON } = render(<DeviceEntry {...baseProps} />);
        expect(toJSON()).not.toBeNull();
    });

    it('calls onClick when the row is pressed', () => {
        const onClick = jest.fn();
        const { getByText } = render(<DeviceEntry {...baseProps} onClick={onClick} />);
        fireEvent.press(getByText('Tacx Neo'));
        expect(onClick).toHaveBeenCalled();
    });

    it('offers Delete only after a long press and calls onDelete when it is pressed', () => {
        const onDelete = jest.fn();
        const { getByText, queryByText } = render(<DeviceEntry {...baseProps} onDelete={onDelete} />);
        expect(queryByText('Delete')).toBeNull();
        fireEvent(getByText('Tacx Neo'), 'longPress');
        fireEvent.press(getByText('Delete'));
        expect(onDelete).toHaveBeenCalled();
    });

    it('does not offer Delete on a long press when the row is disabled', () => {
        const { getByText, queryByText } = render(<DeviceEntry {...baseProps} disabled />);
        fireEvent(getByText('Tacx Neo'), 'longPress');
        expect(queryByText('Delete')).toBeNull();
    });

    it('does not render a delete action when onDelete is not provided', () => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { onDelete, ...rest } = baseProps;
        const { queryByText } = render(<DeviceEntry {...rest} />);
        expect(queryByText('Delete')).toBeNull();
    });

    it('does not render a delete action when the row is disabled', () => {
        const { queryByText } = render(<DeviceEntry {...baseProps} disabled />);
        expect(queryByText('Delete')).toBeNull();
    });
});
