import React, { useContext } from 'react';
import { Platform, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { TvSafeArea } from './TvSafeArea';
import { TV_INSETS } from '../../utils/tvInsets';

const Insets = () => <Text testID="insets">{JSON.stringify(useContext(SafeAreaInsetsContext))}</Text>;

const renderInsets = () => {
    render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 50, right: 0 }}>
            <TvSafeArea>
                <Insets />
            </TvSafeArea>
        </SafeAreaInsetsContext.Provider>,
    );
    return JSON.parse(screen.getByTestId('insets').props.children);
};

describe('TvSafeArea', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('reports a margin on a TV', () => {
        jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        expect(renderInsets()).toEqual(TV_INSETS);
    });

    it('keeps the insets of a phone or tablet', () => {
        expect(renderInsets()).toEqual({ top: 0, bottom: 0, left: 50, right: 0 });
    });
});
