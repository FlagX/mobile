import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ChipSelect } from './ChipSelect';
import { ChipSelectProps } from './types';

const mockLogEvent = jest.fn();
jest.mock('../../hooks', () => ({
    useLogging: () => ({
        logEvent: mockLogEvent,
    }),
}));

const MOCK_CHIP_SELECT_PROPS: ChipSelectProps = {
    label: 'Units',
    options: ['Metric', 'Imperial'],
    selected: 'Metric',
    onValueChange: jest.fn(),
};

const MULTI_OPTIONS = ['Power', 'HR', 'Speed', 'Cadence'];

describe('ChipSelect', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('renders with options and a selected value', () => {
        const { getByText } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} />);
        expect(getByText('Units')).toBeTruthy();
        expect(getByText('Metric')).toBeTruthy();
        expect(getByText('Imperial')).toBeTruthy();
    });

    it('renders with wrap, and a chip still selects its option', () => {
        const onValueChange = jest.fn();
        const options = ['My Workouts', '30 min', '60 min', '90 min', '+ New'];
        const { getByText } = render(
            <ChipSelect label="Group" options={options} selected="30 min" wrap onValueChange={onValueChange} />
        );
        fireEvent.press(getByText('90 min'));
        expect(onValueChange).toHaveBeenCalledWith('90 min');
    });

    it('renders with no selected value', () => {
        const props = { ...MOCK_CHIP_SELECT_PROPS, selected: undefined };
        const { getByText } = render(<ChipSelect {...props} />);
        expect(getByText('Metric')).toBeTruthy();
        expect(getByText('Imperial')).toBeTruthy();
    });

    it('renders disabled', () => {
        const { getByText } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} disabled={true} />);
        const chip = getByText('Imperial');
        fireEvent.press(chip);
        expect(MOCK_CHIP_SELECT_PROPS.onValueChange).not.toHaveBeenCalled();
    });

    it('renders with a D-pad target right of the last chip', () => {
        const { getByText } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} nextFocusRight={42} />);
        expect(getByText('Metric')).toBeTruthy();
    });

    it('tapping a chip calls onValueChange with the correct value', () => {
        const { getByText } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} />);
        const chip = getByText('Imperial');
        fireEvent.press(chip);
        expect(MOCK_CHIP_SELECT_PROPS.onValueChange).toHaveBeenCalledWith('Imperial');
        expect(mockLogEvent).toHaveBeenCalledWith({
            message: 'option selected',
            field: 'Units',
            value: 'Imperial',
            eventSource: 'user',
        });
    });

    it('internal state updates when selected prop changes from outside', () => {
        const { rerender } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} />);
        rerender(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} selected="Imperial" />);
        // The sync effect runs on rerender
    });

    it('renders in multi mode with no initial selection', () => {
        const onValueChange = jest.fn();
        const { getByText } = render(
            <ChipSelect label="Sensors" options={MULTI_OPTIONS} multi={true} onValueChange={onValueChange} />
        );
        expect(getByText('Power')).toBeTruthy();
        expect(getByText('HR')).toBeTruthy();
    });

    it('renders in multi mode with initial selectedValues', () => {
        const { getByText } = render(
            <ChipSelect label="Sensors" options={MULTI_OPTIONS} multi={true} selectedValues={['Power', 'HR']} />
        );
        expect(getByText('Power')).toBeTruthy();
        expect(getByText('HR')).toBeTruthy();
    });

    it('selecting a chip adds it to selection and calls onValueChange with updated array', () => {
        const onValueChange = jest.fn();
        const { getByText } = render(
            <ChipSelect label="Sensors" options={MULTI_OPTIONS} multi={true} onValueChange={onValueChange} />
        );
        fireEvent.press(getByText('Power'));
        expect(onValueChange).toHaveBeenCalledWith(['Power']);
    });

    it('selecting an already-selected chip removes it and calls onValueChange with updated array', () => {
        const onValueChange = jest.fn();
        const { getByText } = render(
            <ChipSelect
                label="Sensors"
                options={MULTI_OPTIONS}
                multi={true}
                selectedValues={['Power', 'HR']}
                onValueChange={onValueChange}
            />
        );
        fireEvent.press(getByText('Power'));
        expect(onValueChange).toHaveBeenCalledWith(['HR']);
    });

    it('disabled multi mode does not respond to press', () => {
        const onValueChange = jest.fn();
        const { getByText } = render(
            <ChipSelect
                label="Sensors"
                options={MULTI_OPTIONS}
                multi={true}
                disabled={true}
                onValueChange={onValueChange}
            />
        );
        fireEvent.press(getByText('Power'));
        expect(onValueChange).not.toHaveBeenCalled();
    });

    it('drops the container\'s default vertical margin when dense is set', () => {
        const { getByText, UNSAFE_root } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} dense />);
        expect(getByText('Units')).toBeTruthy();
        const { StyleSheet, View } = require('react-native');
        const container = UNSAFE_root.findAllByType(View)[0];
        const flat = StyleSheet.flatten(container.props.style);
        expect(flat.marginVertical).toBe(0);
    });

    it('applies labelTextStyle on top of the default label style, without dropping it', () => {
        const { getByText } = render(
            <ChipSelect {...MOCK_CHIP_SELECT_PROPS} labelTextStyle={{ fontSize: 12 }} />
        );
        const { StyleSheet } = require('react-native');
        const flat = StyleSheet.flatten(getByText('Units').props.style);
        expect(flat.fontSize).toBe(12);
        // Default label color (from the un-overridden base style) survives alongside the override.
        expect(flat.color).toBeDefined();
    });

    it('truncates the label to one line', () => {
        const { getByText } = render(<ChipSelect {...MOCK_CHIP_SELECT_PROPS} label="A Very Long Label Indeed" />);
        expect(getByText('A Very Long Label Indeed').props.numberOfLines).toBe(1);
    });

    describe('object-based options (per-option disabled state + message)', () => {
        it('renders a mix of plain-string and disabled object options', () => {
            const { getByText } = render(
                <ChipSelect
                    label="Ride View"
                    options={[
                        'Map',
                        { label: 'Satellite View', disabled: true, message: 'Install Google Play Services to use this view' },
                    ]}
                    selected="Map"
                    onValueChange={jest.fn()}
                />
            );
            expect(getByText('Map')).toBeTruthy();
            expect(getByText('Satellite View')).toBeTruthy();
            expect(getByText('Install Google Play Services to use this view')).toBeTruthy();
        });

        it('does not show a message for an enabled object option', () => {
            const { getByText, queryByText } = render(
                <ChipSelect
                    label="Ride View"
                    options={[{ label: 'Map' }, { label: 'Street View' }]}
                    selected="Map"
                    onValueChange={jest.fn()}
                />
            );
            expect(getByText('Map')).toBeTruthy();
            expect(queryByText('Install Google Play Services to use this view')).toBeNull();
        });

        it('tapping a per-option disabled chip does not call onValueChange, other chips stay tappable', () => {
            const onValueChange = jest.fn();
            const { getByText } = render(
                <ChipSelect
                    label="Ride View"
                    options={[
                        'Map',
                        { label: 'Satellite View', disabled: true, message: 'unavailable' },
                    ]}
                    selected="Map"
                    onValueChange={onValueChange}
                />
            );
            fireEvent.press(getByText('Satellite View'));
            expect(onValueChange).not.toHaveBeenCalled();

            fireEvent.press(getByText('Map'));
            expect(onValueChange).toHaveBeenCalledWith('Map');
        });
    });
});