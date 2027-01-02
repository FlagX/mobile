import React from 'react';
import { Platform, TouchableOpacity } from 'react-native';
import * as RendererProxy from 'react-native/Libraries/ReactNative/RendererProxy';
import { render } from '@testing-library/react-native';
import { AppSettingsView } from './AppSettingsView';
import { AppSettingsViewProps } from './types';
import { Button } from '../ButtonBar/ButtonBar';

jest.mock('incyclist-services', () => ({
    AppsOperation: {
        ROUTEDATA: 'routeData',
        ACTIVITYDATA: 'activityData',
    },
}));

jest.mock('../Dialog', () => {
    const { Text } = require('react-native');
    return {
        Dialog: ({ children, title }: { children: React.ReactNode; title: string }) => (
            <>
                <Text>{title}</Text>
                {children}
            </>
        ),
    };
});

const MOCK_CONNECT_BUTTON = () => <Button label="Connect" onClick={jest.fn()} />;

const MOCK_PROPS: AppSettingsViewProps = {
    title: 'Strava Settings',
    isConnected: false,
    isConnecting: false,
    connectButton: MOCK_CONNECT_BUTTON,
    onBack: jest.fn(),
};

describe('AppSettingsView', () => {
    it('renders in normal layout, disconnected', () => {
        const { getByText } = render(<AppSettingsView {...MOCK_PROPS} />);
        expect(getByText('Strava Settings')).toBeTruthy();
        expect(getByText('Connect')).toBeTruthy();
    });

    it('renders in compact layout, disconnected', () => {
        const { getByText } = render(<AppSettingsView {...MOCK_PROPS} compact={true} />);
        expect(getByText('Strava Settings')).toBeTruthy();
        expect(getByText('Connect')).toBeTruthy();
    });

    it('renders connected state (shows OperationsSelector, Disconnect button)', () => {
        const { getByText, queryByText } = render(
            <AppSettingsView 
                {...MOCK_PROPS} 
                isConnected={true} 
                operations={[]} 
            />
        );
        expect(getByText('Disconnect')).toBeTruthy();
        expect(queryByText('Connect')).toBeNull();
    });

    it('renders with isConnecting={true} (shows ActivityIndicator)', () => {
        const { UNSAFE_getByType } = render(
            <AppSettingsView {...MOCK_PROPS} isConnecting={true} />
        );
        const { ActivityIndicator } = require('react-native');
        expect(UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    });

    it('renders with operations={undefined} without crashing', () => {
        const { getByText } = render(
            <AppSettingsView {...MOCK_PROPS} isConnected={true} operations={undefined} />
        );
        expect(getByText('Strava Settings')).toBeTruthy();
    });

    it('renders AppSettingsView with standalone={false} without crashing', () => {
        const { queryByText, getByText } = render(
            <AppSettingsView {...MOCK_PROPS} standalone={false} />
        );
        // Should not show the Dialog title
        expect(queryByText('Strava Settings')).toBeNull();
        expect(getByText('Connect')).toBeTruthy();
    });

    it('renders AppSettingsView with standalone={true} (default) without crashing', () => {
        const { getByText } = render(
            <AppSettingsView {...MOCK_PROPS} />
        );
        // Should show the Dialog title
        expect(getByText('Strava Settings')).toBeTruthy();
    });

    describe('the remote of a TV', () => {
        beforeEach(() => {
            jest.spyOn(RendererProxy, 'findNodeHandle').mockReturnValue(7);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        // Disconnect comes first, then the chips of the operations
        const renderDisconnect = (operations: AppSettingsViewProps['operations']) => render(
            <AppSettingsView {...MOCK_PROPS} isConnected={true} operations={operations} />
        ).UNSAFE_getAllByType(TouchableOpacity)[0];

        it('leads from Disconnect down to the first operation', () => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
            expect(renderDisconnect([{ operation: 'ActivityUpload', enabled: true }]).props.nextFocusDown).toBe(7);
        });

        it('leaves the way down to Android without operations', () => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
            expect(renderDisconnect([]).props.nextFocusDown).toBeUndefined();
        });

        it('changes nothing on other devices', () => {
            expect(renderDisconnect([{ operation: 'ActivityUpload', enabled: true }]).props.nextFocusDown).toBeUndefined();
        });
    });
});
