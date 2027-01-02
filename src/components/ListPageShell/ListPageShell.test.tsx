import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as SafeAreaContext from 'react-native-safe-area-context';
import { ListPageShell } from './ListPageShell';

const mockNavigationBar = jest.fn();
jest.mock('../NavigationBar', () => {
    const { TouchableOpacity, Text: RNText } = require('react-native');
    return {
        NavigationBar: (props: any) => {
            mockNavigationBar(props);
            return (
                <TouchableOpacity testID="nav-bar" onPress={() => props.onClick('routes')}>
                    <RNText>nav-bar</RNText>
                </TouchableOpacity>
            );
        },
    };
});

jest.mock('../MainBackground', () => ({
    MainBackground: ({ children }: any) => children,
}));

describe('ListPageShell', () => {
    const baseProps = {
        compact: false,
        navSelected: 'workouts' as const,
        onNavigate: jest.fn(),
        title: 'WORKOUTS',
    };

    beforeEach(() => jest.clearAllMocks());

    it('renders the title and the children in the list area', () => {
        const { getByText } = render(
            <ListPageShell {...baseProps}>
                <Text>list-content</Text>
            </ListPageShell>
        );
        expect(getByText('WORKOUTS')).toBeTruthy();
        expect(getByText('list-content')).toBeTruthy();
    });

    it('renders headerLeft/headerRight/belowHeader when provided', () => {
        const { getByText } = render(
            <ListPageShell
                {...baseProps}
                headerLeft={<Text>left</Text>}
                headerRight={<Text>right</Text>}
                belowHeader={<Text>below-header</Text>}
            >
                <Text>list-content</Text>
            </ListPageShell>
        );
        expect(getByText('left')).toBeTruthy();
        expect(getByText('right')).toBeTruthy();
        expect(getByText('below-header')).toBeTruthy();
    });

    it('passes navSelected/compact through to NavigationBar and forwards its click', () => {
        const onNavigate = jest.fn();
        const { getByTestId } = render(
            <ListPageShell {...baseProps} onNavigate={onNavigate} navSelected="routes">
                <Text>list-content</Text>
            </ListPageShell>
        );

        expect(mockNavigationBar).toHaveBeenCalledWith(
            expect.objectContaining({ selected: 'routes', compact: false })
        );

        fireEvent.press(getByTestId('nav-bar'));
        expect(onNavigate).toHaveBeenCalledWith('routes');
    });

    it('renders without crashing in compact mode', () => {
        render(
            <ListPageShell {...baseProps} compact={true}>
                <Text>list-content</Text>
            </ListPageShell>
        );
        expect(mockNavigationBar).toHaveBeenCalledWith(expect.objectContaining({ compact: true }));
    });

    // App is landscape-locked, so the notch sits on left/right (whichever edge the current
    // rotation puts it on) and the home indicator sits at the bottom.
    it('pads the shell for the notch and home indicator on let and right edges', () => {
        jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 5, left: 24, right: 0, bottom: 34 });

        const { UNSAFE_root } = render(
            <ListPageShell {...baseProps}>
                <Text>list-content</Text>
            </ListPageShell>
        );

        const container = UNSAFE_root.findAllByType(View).find((v: any) => {
            const flat = StyleSheet.flatten(v.props.style);
            return typeof flat?.paddingLeft === 'number';
        });

        expect(container).toBeTruthy();
        const flat = StyleSheet.flatten(container!.props.style);
        expect(flat.paddingLeft).toBe(24);
        expect(flat.paddingRight).toBe(0);

        jest.restoreAllMocks();
    });

    describe('margins on the left and right', () => {
        const paddingOf = (node: any) => StyleSheet.flatten(node.props.style).paddingLeft;
        const paddedAncestors = (node: any) => {
            const paddings = [];
            for (let n = node.parent; n; n = n.parent) {
                if (typeof n.type === 'string' && paddingOf(n) === 24) paddings.push(n);
            }
            return paddings.length;
        };
        const renderShell = () => {
            jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 0, bottom: 0, left: 24, right: 24 });
            const { getByTestId, getByText } = render(
                <ListPageShell {...baseProps} compact>
                    <Text>list-content</Text>
                </ListPageShell>
            );
            return { bar: paddedAncestors(getByTestId('nav-bar')), list: paddedAncestors(getByText('list-content')) };
        };

        afterEach(() => jest.restoreAllMocks());

        it('keeps the bar and the list clear of a notch on a phone', () => {
            expect(renderShell()).toEqual({ bar: 1, list: 1 });
        });

        it('keeps the bar at full width on a TV', () => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
            expect(renderShell()).toEqual({ bar: 0, list: 1 });
        });
    });
});
