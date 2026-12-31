import type { BluetoothAction, BluetoothIssueDisplayProps } from 'incyclist-services'

export interface BluetoothIssueNoticeProps {
    issue: BluetoothIssueDisplayProps
    onAction?: (action: BluetoothAction) => void
}
