import { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { BleInterfaceSettingsView } from './BleInterfaceSettingsView';
import {
    MOCK_ISSUE_BLOCKED, MOCK_ISSUE_DISABLED, MOCK_ISSUE_LOCATION, MOCK_ISSUE_OFF_ANDROID, MOCK_ISSUE_OFF_IOS, MOCK_ISSUE_PERMISSION,
} from '../BluetoothIssueNotice/BluetoothIssueNotice.mock';

const meta: Meta<typeof BleInterfaceSettingsView> = {
    title: 'Components/BleInterfaceSettings',
    component: BleInterfaceSettingsView,
    args: {
        state: 'error',
        enabled: true,
        onClose: fn(),
        onDisable: fn(),
        onAction: fn(),
    },
};

export default meta;

type Story = StoryObj<typeof BleInterfaceSettingsView>;

export const Active: Story = { args: { state: 'scanning' } };
export const Disabled: Story = { args: { state: 'disabled', enabled: false, bluetoothIssue: MOCK_ISSUE_DISABLED } };
export const PermissionMissing: Story = { args: { bluetoothIssue: MOCK_ISSUE_PERMISSION } };
export const PermissionBlocked: Story = { args: { bluetoothIssue: MOCK_ISSUE_BLOCKED } };
export const BluetoothOffAndroid: Story = { args: { bluetoothIssue: MOCK_ISSUE_OFF_ANDROID } };
export const BluetoothOffIOS: Story = { args: { bluetoothIssue: MOCK_ISSUE_OFF_IOS } };
export const LocationOff: Story = { args: { bluetoothIssue: MOCK_ISSUE_LOCATION } };
