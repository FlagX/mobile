import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { QrCodeDialog } from './QrCodeDialog';

const meta: Meta<typeof QrCodeDialog> = {
    title: 'Components/QrCodeDialog',
    component: QrCodeDialog,
    args: { onClose: fn() },
};

export default meta;
type Story = StoryObj<typeof QrCodeDialog>;

export const Default: Story = {
    args: { title: 'Strava club', url: 'https://www.strava.com/clubs/1029407', addressText: 'strava.com/clubs/1029407' },
};

export const LongAddress: Story = {
    args: { title: 'Upload', url: `https://incyclist.com/${'a-long-address/'.repeat(12)}` },
};
