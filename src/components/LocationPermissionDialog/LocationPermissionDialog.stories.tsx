import type { Meta, StoryObj } from '@storybook/react-native-web-vite'
import { fn } from 'storybook/test'
import { LocationPermissionDialog } from './LocationPermissionDialog'

const meta: Meta<typeof LocationPermissionDialog> = {
    title: 'Components/LocationPermissionDialog',
    component: LocationPermissionDialog,
    args: { onContinue: fn(), onNotNow: fn() },
}

export default meta

export const Default: StoryObj<typeof LocationPermissionDialog> = {}
