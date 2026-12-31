import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Button } from '../ButtonBar';
import { BleInterfaceSettingsView } from './BleInterfaceSettingsView';
import { MOCK_ISSUE_DISABLED, MOCK_ISSUE_LOCATION, MOCK_ISSUE_OFF_IOS } from '../BluetoothIssueNotice/BluetoothIssueNotice.mock';

const callbacks = { onClose: jest.fn(), onDisable: jest.fn(), onAction: jest.fn() };

describe('BleInterfaceSettingsView', () => {
    beforeEach(() => jest.clearAllMocks());

    it('shows the reason with the button that solves it, and can still turn Bluetooth off in the app', () => {
        const { getByText } = render(<BleInterfaceSettingsView {...callbacks} enabled bluetoothIssue={MOCK_ISSUE_LOCATION} />);

        expect(getByText(MOCK_ISSUE_LOCATION.text)).toBeTruthy();
        fireEvent.press(getByText('Open settings'));
        expect(callbacks.onAction).toHaveBeenCalledWith('open-location-settings');
        fireEvent.press(getByText('Disable'));
        expect(callbacks.onDisable).toHaveBeenCalledTimes(1);
    });

    it('turned off in the app: offers to turn it on, not to disable it again', () => {
        const { getByText, queryByText } = render(<BleInterfaceSettingsView {...callbacks} enabled={false} bluetoothIssue={MOCK_ISSUE_DISABLED} />);

        fireEvent.press(getByText('Turn on'));
        expect(callbacks.onAction).toHaveBeenCalledWith('enable');
        expect(queryByText('Disable')).toBeNull();
    });

    it('has no button for a reason that the app cannot solve', () => {
        const { getByText, queryByText } = render(<BleInterfaceSettingsView {...callbacks} enabled bluetoothIssue={MOCK_ISSUE_OFF_IOS} />);

        expect(getByText(MOCK_ISSUE_OFF_IOS.text)).toBeTruthy();
        expect(queryByText('Turn on')).toBeNull();
    });

    it('says that all is fine without a reason', () => {
        const { getByText } = render(<BleInterfaceSettingsView {...callbacks} enabled />);
        expect(getByText('Bluetooth is active')).toBeTruthy();
    });

    it('on a TV, starts on the button that solves the issue, or else on Close', () => {
        const focused = (label: string, issue?: typeof MOCK_ISSUE_LOCATION) => {
            const { UNSAFE_getAllByType, unmount } = render(<BleInterfaceSettingsView {...callbacks} enabled bluetoothIssue={issue} />);
            const result = UNSAFE_getAllByType(Button).find(b => b.props.label === label)?.props.preferredFocus;
            unmount();
            return result;
        };

        expect(focused('Open settings', MOCK_ISSUE_LOCATION)).toBe(true);
        expect(focused('Close', MOCK_ISSUE_LOCATION)).toBe(false);
        expect(focused('Close')).toBe(true);
    });
});
