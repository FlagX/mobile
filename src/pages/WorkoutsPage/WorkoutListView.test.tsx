import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { WorkoutListView } from './WorkoutListView';
import { WorkoutListContentProps } from 'incyclist-services';

jest.mock('../../components', () => {
    const { View, Text } = require('react-native');
    return {
        MainBackground: ({ children }: any) => children,
        NavigationBar: () => null,
        WorkoutsTable: () => null,
        ListPageShell: ({ title, headerLeft, headerRight, belowHeader, children }: any) => (
            <View>
                <Text>{title}</Text>
                {headerLeft}
                {headerRight}
                {belowHeader}
                {children}
            </View>
        ),
    };
});

jest.mock('../../components/Icon', () => ({
    Icon: () => null,
}));

const mockIsAvailable = jest.fn((_name: string) => true);
jest.mock('../../bindings/nativeCapabilities', () => ({
    isDeviceFeatureAvailable: (name: string) => mockIsAvailable(name),
}));

const BASE_DATA: WorkoutListContentProps = {
    pageType: 'list',
    loading: false,
    upcoming: null,
    groups: { available: [], selected: null },
    workouts: [],
    selectedId: null,
    isEmpty: true,
    detailWorkoutId: null,
};

const BASE_PROPS = {
    data: BASE_DATA,
    onNavigate: jest.fn(),
    onImport: jest.fn(),
    onSelectGroup: jest.fn(),
};

describe('WorkoutListView', () => {
    it('renders without crashing', () => {
        const { getByText } = render(<WorkoutListView {...BASE_PROPS} />);
        expect(getByText('WORKOUTS')).toBeTruthy();
    });

    it('shows a loading spinner instead of the table while loading with no data yet', () => {
        const { queryByText } = render(
            <WorkoutListView {...BASE_PROPS} data={{ ...BASE_DATA, loading: true, isEmpty: true }} />
        );
        expect(queryByText('Import Workouts')).toBeNull();
    });

    it('renders the import button and forwards the press', () => {
        const onImport = jest.fn();
        const { getByText } = render(<WorkoutListView {...BASE_PROPS} onImport={onImport} />);
        fireEvent.press(getByText('Import Workouts'));
        expect(onImport).toHaveBeenCalledTimes(1);
    });

    it('hides the import button on a device without a file picker', () => {
        mockIsAvailable.mockImplementation((name) => name !== 'file-picker');
        const { queryByText } = render(<WorkoutListView {...BASE_PROPS} />);
        expect(queryByText('Import Workouts')).toBeNull();
        mockIsAvailable.mockImplementation(() => true);
    });
});
