import React from 'react';
import { View, StyleSheet } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { SwipeLockChip } from './SwipeLockChip';
import { colors } from '../../theme/colors';

const meta: Meta<typeof SwipeLockChip> = {
    title: 'Components/SwipeLockChip',
    component: SwipeLockChip,
    args: {
        onPress: fn(),
    },
    decorators: [
        (Story) => (
            <View style={styles.decorator}>
                <Story />
            </View>
        ),
    ],
};

export default meta;

type Story = StoryObj<typeof SwipeLockChip>;

export const Tablet: Story = {
    args: { compact: false },
};

export const TabletWithDetail: Story = {
    args: { compact: false, detail: 'Gear 12' },
};

export const Phone: Story = {
    args: { compact: true },
};

const styles = StyleSheet.create({
    decorator: {
        width: 320,
        height: 120,
        padding: 16,
        backgroundColor: colors.background,
    },
});
