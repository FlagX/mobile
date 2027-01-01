import React from 'react';
import { render } from '@testing-library/react-native';
import { RoutesTable } from './RoutesTable';

const mockCalls: string[] = [];

jest.mock('incyclist-services', () => ({
    Observer: class {
        on() { return this; }
        off() { return this; }
        emit() {}
        stop() {}
    },
}));

jest.mock('../RouteItem', () => ({
    RouteItem: ({ id }: { id: string }) => {
        require('react').useEffect(() => { mockCalls.push(`row ${id}`); }, [id]);
        return null;
    },
}));

const routes = (...ids: string[]) => ids.map(id => ({ id, title: id })) as any;
const onRendered = () => { mockCalls.push('rendered'); };

describe('RoutesTable', () => {
    beforeEach(() => { mockCalls.length = 0; });

    test('reports that it is rendered after all rows are listening', () => {
        render(<RoutesTable routes={routes('a', 'b')} onRendered={onRendered} />);
        expect(mockCalls).toEqual(['row a', 'row b', 'rendered']);
    });

    test('reports again when other routes are shown', () => {
        const { rerender } = render(<RoutesTable routes={routes('a')} onRendered={onRendered} />);
        rerender(<RoutesTable routes={routes('a', 'b')} onRendered={onRendered} />);
        expect(mockCalls).toEqual(['row a', 'rendered', 'row b', 'rendered']);
    });

    test('does not report an empty list', () => {
        render(<RoutesTable routes={[]} onRendered={onRendered} />);
        expect(mockCalls).toEqual([]);
    });
});
