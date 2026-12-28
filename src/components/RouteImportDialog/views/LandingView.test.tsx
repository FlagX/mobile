import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { LandingView } from './LandingView';

describe('LandingView', () => {
    const defaultProps = {
        compact: false,
        onAddGpx: jest.fn(),
        onAddVideoRoute: jest.fn(),
        onSelectFolder: jest.fn(),
        showVideoRouteOption: false,
    };

    it('renders without crashing in normal mode', () => {
        render(<LandingView {...defaultProps} />);
    });

    it('renders without crashing in compact mode', () => {
        render(<LandingView {...defaultProps} compact={true} />);
    });

    // FIXES_BACKLOG.md item #63 - "Add Video Route" used to be permanently disabled via a
    // hardcoded `&& false`. It is now driven entirely by the showVideoRouteOption prop,
    // computed upstream from the VIDEO_ROUTE feature toggle plus platform support.
    it('hides the "Add Video Route" tile when showVideoRouteOption is false', () => {
        const { queryByText } = render(<LandingView {...defaultProps} showVideoRouteOption={false} />);
        expect(queryByText('Add Video Route')).toBeNull();
    });

    it('shows the "Add Video Route" tile when showVideoRouteOption is true', () => {
        const { getByText } = render(<LandingView {...defaultProps} showVideoRouteOption={true} />);
        expect(getByText('Add Video Route')).toBeTruthy();
    });

    it('invokes onAddVideoRoute when the tile is pressed', () => {
        const onAddVideoRoute = jest.fn();
        const { getByText } = render(
            <LandingView {...defaultProps} showVideoRouteOption={true} onAddVideoRoute={onAddVideoRoute} />
        );
        fireEvent.press(getByText('Add Video Route'));
        expect(onAddVideoRoute).toHaveBeenCalledTimes(1);
    });
});
describe('LandingView route server tile', () => {
    const props = {
        compact: false,
        onAddGpx: jest.fn(),
        onAddVideoRoute: jest.fn(),
        onSelectFolder: jest.fn(),
        showVideoRouteOption: false,
    };

    it('is not shown without a handler', () => {
        const { queryByText } = render(<LandingView {...props} />);
        expect(queryByText('Add Route Server')).toBeNull();
    });

    it('is shown with its subline and opens the add view when pressed', () => {
        const onAddRouteServer = jest.fn();
        const { getByText } = render(<LandingView {...props} onAddRouteServer={onAddRouteServer} />);

        expect(getByText('Collections from other riders')).toBeTruthy();
        fireEvent.press(getByText('Add Route Server'));
        expect(onAddRouteServer).toHaveBeenCalledTimes(1);
    });

    it('shows no Route Sharing link unless a handler is provided', () => {
        const { queryByText } = render(<LandingView {...props} />);
        expect(queryByText('Use Route Sharing')).toBeNull();
    });

    it('invokes onUseRouteSharing when the link is pressed', () => {
        const onUseRouteSharing = jest.fn();
        const { getByText } = render(<LandingView {...props} onUseRouteSharing={onUseRouteSharing} />);
        fireEvent.press(getByText('Use Route Sharing'));
        expect(onUseRouteSharing).toHaveBeenCalledTimes(1);
    });
});

describe('LandingView on a device without file and folder picker', () => {
    const props = {
        compact: false,
        onAddVideoRoute: jest.fn(),
        onAddRouteServer: jest.fn(),
        showVideoRouteOption: false,
    };

    it('offers files and folders if the device can pick them', () => {
        const { getByText } = render(<LandingView {...props} onAddGpx={jest.fn()} onSelectFolder={jest.fn()} />);
        expect(getByText('Add GPX')).toBeTruthy();
        expect(getByText('Import Video Library')).toBeTruthy();
    });

    it('leaves only what works without a file and folder picker', () => {
        const { queryByText, getByText } = render(<LandingView {...props} />);
        expect(queryByText('Add GPX')).toBeNull();
        expect(queryByText('Import Video Library')).toBeNull();
        expect(getByText('Add Route Server')).toBeTruthy();
    });

    it('explains how video routes get there, if Route Sharing is available', () => {
        const onUseRouteSharing = jest.fn();
        const { getByText } = render(<LandingView {...props} onUseRouteSharing={onUseRouteSharing} />);
        expect(getByText(/Files can't be opened on this device\. Add your video routes to Incyclist on your computer/)).toBeTruthy();
        fireEvent.press(getByText('Use Route Sharing'));
        expect(onUseRouteSharing).toHaveBeenCalledTimes(1);
    });

    it('says why the imports are missing without mentioning Route Sharing, if that is not available', () => {
        const { getByText, queryByText } = render(<LandingView {...props} />);
        expect(getByText(/Files can't be opened on this device/)).toBeTruthy();
        expect(queryByText(/computer|Route Sharing/)).toBeNull();
    });

    it('keeps the short question where files can be opened', () => {
        const { getByText, queryByText } = render(<LandingView {...props} onAddGpx={jest.fn()} onUseRouteSharing={jest.fn()} />);
        expect(getByText(/Videos on your computer\?/)).toBeTruthy();
        expect(queryByText(/Files can't be opened/)).toBeNull();
    });
});
