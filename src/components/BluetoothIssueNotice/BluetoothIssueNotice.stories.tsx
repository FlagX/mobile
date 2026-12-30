import type { Meta, StoryObj } from '@storybook/react-native-web-vite'
import { fn } from 'storybook/test'
import { BluetoothIssueNotice } from './BluetoothIssueNotice'
import { MOCK_ISSUE_LOCATION, MOCK_ISSUE_OFF_IOS } from './BluetoothIssueNotice.mock'

const meta: Meta<typeof BluetoothIssueNotice> = {
    title: 'Components/BluetoothIssueNotice',
    component: BluetoothIssueNotice,
    args: { onAction: fn() },
}

export default meta

type Story = StoryObj<typeof BluetoothIssueNotice>

export const LocationOff: Story = { args: { issue: MOCK_ISSUE_LOCATION } }
export const WithoutLink: Story = { args: { issue: MOCK_ISSUE_OFF_IOS } }
