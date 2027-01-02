import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { BackHandler, Platform, StyleSheet, TouchableOpacity } from 'react-native';
import * as RendererProxy from 'react-native/Libraries/ReactNative/RendererProxy';
import * as SafeAreaContext from 'react-native-safe-area-context';
import { SettingsSlideIn, computeCompactRowHeight } from './SettingsSlideIn';
import { SettingsSectionItem } from './types';

const MOCK_SECTIONS: SettingsSectionItem[] = [
    { label: 'Gear',    onPress: jest.fn() },
    { label: 'Ride',    onPress: jest.fn() },
    { label: 'Routes',  onPress: jest.fn() },
    { label: 'Apps',    onPress: jest.fn() },
    { label: 'Support', onPress: jest.fn() },
];

describe('SettingsSlideIn', () => {
    it('renders null when visible=false and animation complete', () => {
        const { queryByTestId } = render(
            <SettingsSlideIn 
                visible={false} 
                sections={MOCK_SECTIONS} 
                onClose={jest.fn()} 
                onSectionPress={jest.fn()} 
            />
        );
        expect(queryByTestId('settings-slide-in')).toBeNull();
    });

    it('renders section rows when visible=true', () => {
        const { getByText } = render(
            <SettingsSlideIn 
                visible={true} 
                sections={MOCK_SECTIONS} 
                onClose={jest.fn()} 
                onSectionPress={jest.fn()} 
            />
        );
        
        expect(getByText('Gear')).toBeTruthy();
        expect(getByText('Ride')).toBeTruthy();
        expect(getByText('Apps')).toBeTruthy();
        expect(getByText('Support')).toBeTruthy();
    });

    it('tapping a section row calls onSectionPress with the correct label', () => {
        const onSectionPress = jest.fn();
        const { getByTestId } = render(
            <SettingsSlideIn 
                visible={true} 
                sections={MOCK_SECTIONS} 
                onClose={jest.fn()} 
                onSectionPress={onSectionPress} 
            />
        );

        fireEvent.press(getByTestId('section-Gear'));
        expect(onSectionPress).toHaveBeenCalledWith('Gear');
    });

    it('tapping the backdrop calls onClose', () => {
        const onClose = jest.fn();
        const { getByTestId } = render(
            <SettingsSlideIn 
                visible={true} 
                sections={MOCK_SECTIONS} 
                onClose={onClose} 
                onSectionPress={jest.fn()} 
            />
        );

        fireEvent.press(getByTestId('settings-backdrop'));
        expect(onClose).toHaveBeenCalled();
    });

    describe('closing with a screen reader', () => {
        const renderPanel = (onClose = jest.fn()) => render(
            <SettingsSlideIn visible={true} sections={MOCK_SECTIONS} onClose={onClose} onSectionPress={jest.fn()} />
        );

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('offers a labelled button on phones and tablets', () => {
            const onClose = jest.fn();
            fireEvent.press(renderPanel(onClose).getByRole('button', { name: 'Close settings' }));
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('keeps the remote of a TV away from it, which has Back', () => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
            expect(renderPanel().getByTestId('settings-slide-in-tap-zone').props).toMatchObject({ accessible: false, focusable: false });
        });
    });

    describe('the remote of a TV', () => {
        const directions = ['nextFocusLeft', 'nextFocusRight', 'nextFocusUp', 'nextFocusDown'] as const;
        // the directions in which a row leads to itself
        const blocked = (row: { props: Record<string, unknown> }) => directions.filter(d => row.props[d] !== undefined);

        beforeEach(() => {
            jest.spyOn(RendererProxy, 'findNodeHandle').mockReturnValue(7);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        const renderRows = () => render(
            <SettingsSlideIn
                visible={true}
                sections={MOCK_SECTIONS.slice(0, 3)}
                onClose={jest.fn()}
                onSectionPress={jest.fn()}
            />
        ).UNSAFE_getAllByType(TouchableOpacity).filter(t => String(t.props.testID).startsWith('section-'));

        it('stays in the panel, which covers the page and the navigation bar', () => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
            const [first, middle, last] = renderRows();
            expect(blocked(first)).toEqual(['nextFocusLeft', 'nextFocusRight', 'nextFocusUp']);
            expect(blocked(middle)).toEqual(['nextFocusLeft', 'nextFocusRight']);
            expect(blocked(last)).toEqual(['nextFocusLeft', 'nextFocusRight', 'nextFocusDown']);
        });

        it('changes nothing on other devices', () => {
            renderRows().forEach(row => expect(blocked(row)).toEqual([]));
        });
    });

    describe('Android Back', () => {
        let backListeners: Array<() => boolean>;

        beforeEach(() => {
            backListeners = [];
            jest.replaceProperty(Platform, 'OS', 'android');
            jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
                backListeners.push(listener as () => boolean);
                return { remove: () => { backListeners = backListeners.filter(l => l !== listener); } };
            });
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('closes the panel while it is open, instead of leaving the app', () => {
            const onClose = jest.fn();
            render(<SettingsSlideIn visible={true} sections={MOCK_SECTIONS} onClose={onClose} onSectionPress={jest.fn()} />);

            expect(backListeners).toHaveLength(1);
            expect(backListeners[0]()).toBe(true);
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('leaves Back alone while the panel is closed', () => {
            const { rerender } = render(<SettingsSlideIn visible={true} sections={MOCK_SECTIONS} onClose={jest.fn()} onSectionPress={jest.fn()} />);
            rerender(<SettingsSlideIn visible={false} sections={MOCK_SECTIONS} onClose={jest.fn()} onSectionPress={jest.fn()} />);

            expect(backListeners).toHaveLength(0);
        });
    });

    describe('computeCompactRowHeight', () => {
        it('fits all five rows on a 360dp-high phone (S23 landscape) without scrolling', () => {
            // 360 - 45.33 nav strip - 15 gesture inset - 2*12 list padding
            const available = 360 - 45.33 - 15 - 24;
            const rowHeight = computeCompactRowHeight(available, 5);
            expect(rowHeight).toBeGreaterThanOrEqual(48);
            expect(rowHeight * 5).toBeLessThanOrEqual(available);
        });

        it('caps the row height on taller screens', () => {
            expect(computeCompactRowHeight(1000, 5)).toBe(64);
        });

        it('never goes below the 48dp touch target and cuts the last row in half when rows do not fit', () => {
            const available = 200;
            const rowHeight = computeCompactRowHeight(available, 5);
            expect(rowHeight).toBeGreaterThanOrEqual(48);
            expect(available / rowHeight).toBeCloseTo(Math.floor(available / rowHeight - 0.5) + 0.5);
        });
    });

    // This panel is always mounted inside ListPageShell's own tree (via NavigationBar), which
    // already shifts everything clear of the notch/cutout via its own paddingLeft/paddingRight -
    // adding a second safe-area inset here doubled it. Row padding is the fixed baseline only.
    describe('safe-area insets', () => {
        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('does not add its own safe-area inset on top of the baseline row padding', () => {
            jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({ top: 0, left: 30, right: 0, bottom: 0 });

            const { getByTestId } = render(
                <SettingsSlideIn
                    visible={true}
                    sections={MOCK_SECTIONS}
                    onClose={jest.fn()}
                    onSectionPress={jest.fn()}
                />
            );

            const row = getByTestId('section-Gear');
            const flat = StyleSheet.flatten(row.props.style);
            expect(flat.paddingHorizontal).toBe(20);
        });
    });
});