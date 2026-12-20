import React from 'react';
import { View, StyleSheet } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { RideSwipeFeedback } from './RideSwipeFeedback';
import { colors } from '../../theme/colors';

const meta: Meta<typeof RideSwipeFeedback> = {
    title: 'Components/RideSwipeFeedback',
    component: RideSwipeFeedback,
    args: {
        onUndo: undefined,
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

type Story = StoryObj<typeof RideSwipeFeedback>;

export const StepBack: Story = {
    args: { visible: true, message: '◀ Step Back' },
};

export const StepForward: Story = {
    args: { visible: true, message: 'Step Forward ▶' },
};

export const LoadIncrease: Story = {
    args: { visible: true, message: '+1%' },
};

export const LoadDecrease: Story = {
    args: { visible: true, message: '-1%' },
};

/** A burst of workout step swipes that can still be undone */
export const StepBurstWithUndo: Story = {
    args: { visible: true, message: 'Skipped 2 steps', onUndo: fn() },
};

/** A burst of load swipes (ride without workout) that can still be undone */
export const LoadBurstWithUndo: Story = {
    args: { visible: true, message: '+10 W', onUndo: fn() },
};

export const Hidden: Story = {
    args: { visible: false, message: '+1%' },
};

/** Pure black backdrop — the workout-only ride screen. The border must carry the pill's edge. */
export const OnBlackBackground: Story = {
    decorators: [
        (Story) => (
            <View style={[styles.decorator, styles.black]}>
                <Story />
            </View>
        ),
    ],
    args: { visible: true, message: '+1%' },
};

/** Bright backdrop — stand-in for Phase 2's workout+route mode (daylight video/map). */
export const OnLightBackground: Story = {
    decorators: [
        (Story) => (
            <View style={[styles.decorator, styles.light]}>
                <Story />
            </View>
        ),
    ],
    args: { visible: true, message: '◀ Step Back' },
};

const styles = StyleSheet.create({
    decorator: {
        width: 480,
        height: 300,
        backgroundColor: colors.background,
    },
    black: {
        backgroundColor: '#000',
    },
    light: {
        backgroundColor: '#b8c4b0',
    },
});
