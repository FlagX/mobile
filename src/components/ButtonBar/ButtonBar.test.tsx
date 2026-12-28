import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { Button, ButtonBar } from './ButtonBar';
import { useScreenLayout } from '../../hooks';
import { EditNumber } from '../EditNumber';

jest.mock('../../hooks', () => ({
    useLogging: () => ({ logEvent: jest.fn(), logError: jest.fn() }),
    useScreenLayout: jest.fn(() => 'normal'),
}));

describe('Button', () => {
    beforeEach(() => jest.clearAllMocks());

    it('renders with no hitSlop in normal (non-compact) layout', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('normal');

        const { getByText } = render(<Button id="a" label="OK" onClick={jest.fn()} />);
        const touchable = getByText('OK').parent?.parent;

        expect(touchable?.props.hitSlop).toBeUndefined();
    });

    // Compact mode's small visible size is intentional (saves vertical space in landscape on
    // short phones) and must not change - the touch target is expanded via hitSlop instead of
    // growing the button, and kept within the 8px marginHorizontal gap between buttons so
    // neighboring buttons' tappable regions don't overlap.
    it('expands the touchable region via hitSlop in compact layout, without growing the button', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('compact');

        const { getByText } = render(<Button id="a" label="OK" onClick={jest.fn()} />);
        const touchable = getByText('OK').parent?.parent;

        expect(touchable?.props.hitSlop).toEqual(expect.objectContaining({
            top: expect.any(Number),
            bottom: expect.any(Number),
        }));
        expect(touchable?.props.hitSlop.top).toBeGreaterThan(0);
        expect(touchable?.props.hitSlop.bottom).toBeGreaterThan(0);
        // marginHorizontal between adjacent buttons is 8px each side (16px total gap) - the
        // horizontal hitSlop must stay under that so two buttons' hit-slop regions can't overlap.
        expect(touchable?.props.hitSlop.left).toBeLessThan(8);
        expect(touchable?.props.hitSlop.right).toBeLessThan(8);
    });

    // The compact button is about 34 high (14 text plus 8 padding above and below): with the
    // vertical hitSlop, its touch target reaches the 48 dp minimum.
    it('in compact layout, its touch target is at least 48 high', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('compact');

        const { getByText } = render(<Button id="a" label="OK" onClick={jest.fn()} />);
        const { top, bottom } = getByText('OK').parent?.parent?.props.hitSlop;

        expect(34 + top + bottom).toBeGreaterThanOrEqual(48);
    });

    it('still fires onClick when compact', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('compact');
        const onClick = jest.fn();

        const { getByText } = render(<Button id="a" label="OK" onClick={onClick} />);
        fireEvent.press(getByText('OK'));

        expect(onClick).toHaveBeenCalled();
    });

    it('does not fire onClick when disabled', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('normal');
        const onClick = jest.fn();

        const { getByText } = render(<Button id="a" label="OK" onClick={onClick} disabled />);
        fireEvent.press(getByText('OK'));

        expect(onClick).not.toHaveBeenCalled();
    });
});

describe('ButtonBar', () => {
    it('renders one Button per entry', () => {
        (useScreenLayout as jest.Mock).mockReturnValue('normal');

        const { getByText } = render(
            <ButtonBar buttons={[
                { id: 'a', label: 'A', onClick: jest.fn() },
                { id: 'b', label: 'B', onClick: jest.fn() },
            ]} />
        );

        expect(getByText('A')).toBeTruthy();
        expect(getByText('B')).toBeTruthy();
    });
});

// A press on a button doesn't take the focus away from the field, so it gets no onBlur
describe('Button with a number field that is still being edited', () => {
    const Form = ({ onStart, onCancel = jest.fn() }: { onStart: (value?: number) => void; onCancel?: () => void }) => {
        const [value, setValue] = React.useState<number | undefined>(5);
        const handleStart = () => onStart(value);
        return (
            <>
                <EditNumber label="Start" value={value} min={0} max={50} onValueChange={setValue} />
                <Button id="start" label="Go" needsValidInput onClick={handleStart} />
                <Button id="cancel" label="Back" onClick={onCancel} />
            </>
        );
    };

    it('uses the number that was typed', async () => {
        const onStart = jest.fn();
        const { getByText, getByDisplayValue } = render(<Form onStart={onStart} />);
        const input = getByDisplayValue('5');
        fireEvent(input, 'focus');
        fireEvent.changeText(input, '12');
        fireEvent.press(getByText('Go'));

        await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
        expect(onStart).toHaveBeenCalledWith(12);
    });

    it('acts at once when no field is being edited', () => {
        const onStart = jest.fn();
        const { getByText, getByDisplayValue } = render(<Form onStart={onStart} />);
        fireEvent(getByDisplayValue('5'), 'focus');
        fireEvent(getByDisplayValue('5'), 'blur');
        fireEvent.press(getByText('Go'));
        expect(onStart).toHaveBeenCalledWith(5);
    });

    it.each([true, false])('does not start with a number that is out of range (field still focused: %s)', async (focused) => {
        const onStart = jest.fn();
        const onCancel = jest.fn();
        const { getByText, getByDisplayValue } = render(<Form onStart={onStart} onCancel={onCancel} />);
        const input = getByDisplayValue('5');
        fireEvent(input, 'focus');
        fireEvent.changeText(input, '99');
        if (!focused) fireEvent(input, 'blur');

        fireEvent.press(getByText('Go'));
        expect(getByText('Maximum value is 50')).toBeTruthy();

        fireEvent.press(getByText('Back'));
        await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
        expect(onStart).not.toHaveBeenCalled();
    });

    it('starts once the number was corrected', async () => {
        const onStart = jest.fn();
        const { getByText, getByDisplayValue } = render(<Form onStart={onStart} />);
        const input = getByDisplayValue('5');
        fireEvent(input, 'focus');
        fireEvent.changeText(input, '99');
        fireEvent.press(getByText('Go'));
        fireEvent.changeText(input, '20');
        fireEvent.press(getByText('Go'));

        await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
        expect(onStart).toHaveBeenCalledWith(20);
    });
});
