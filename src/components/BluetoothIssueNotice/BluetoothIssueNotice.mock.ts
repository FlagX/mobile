import type { BluetoothIssueDisplayProps } from 'incyclist-services'

export const MOCK_ISSUE_PERMISSION: BluetoothIssueDisplayProps = {
    issue: 'permission', text: "Incyclist isn't allowed to use Bluetooth.", shortText: 'Bluetooth not allowed.', link: 'Allow', action: 'request-permission',
}
export const MOCK_ISSUE_BLOCKED: BluetoothIssueDisplayProps = {
    issue: 'blocked', text: 'Bluetooth is blocked for Incyclist. Allow it in the settings.', shortText: 'Bluetooth not allowed.',
    link: 'Open settings', action: 'open-app-settings',
}
export const MOCK_ISSUE_OFF_ANDROID: BluetoothIssueDisplayProps = {
    issue: 'off', text: 'Bluetooth is off on this device.', shortText: 'Bluetooth is off.', link: 'Turn on', action: 'turn-on',
}
export const MOCK_ISSUE_OFF_IOS: BluetoothIssueDisplayProps = {
    issue: 'off', text: 'Bluetooth is off. Turn it on in Control Centre.', shortText: 'Bluetooth is off.',
}
export const MOCK_ISSUE_LOCATION: BluetoothIssueDisplayProps = {
    issue: 'location', text: 'Turn on Location so Android can find your Bluetooth devices.', shortText: 'Turn on Location to find devices.',
    link: 'Open settings', action: 'open-location-settings',
}
export const MOCK_ISSUE_DISABLED: BluetoothIssueDisplayProps = {
    issue: 'disabled', text: 'Bluetooth is turned off in Incyclist.', shortText: 'Bluetooth is turned off in Incyclist.', link: 'Turn on', action: 'enable',
}
