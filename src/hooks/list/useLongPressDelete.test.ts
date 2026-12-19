import { renderHook, act } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useLongPressDelete, DELETE_ACTION_TIMEOUT_MS } from './useLongPressDelete';

const mockLogEvent = jest.fn();

jest.mock('react-native-device-info', () => ({ getVersion: () => '1.0.19' }));
jest.mock('../logging', () => ({
    useLogging: () => ({ logEvent: mockLogEvent, logError: jest.fn() }),
}));

describe('useLongPressDelete', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers();
        Platform.OS = 'ios';
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('opens on long press', () => {
        const { result } = renderHook(() => useLongPressDelete('routes'));
        expect(result.current.open).toBe(false);
        act(() => result.current.onLongPress());
        expect(result.current.open).toBe(true);
    });

    it('does not open when disabled', () => {
        const { result } = renderHook(() => useLongPressDelete('routes', false));
        act(() => result.current.onLongPress());
        expect(result.current.open).toBe(false);
    });

    it('logs list delete with list and trigger, and closes, when Delete is pressed', () => {
        const { result } = renderHook(() => useLongPressDelete('activities'));
        act(() => result.current.onLongPress());
        act(() => result.current.onDeletePressed());
        expect(mockLogEvent).toHaveBeenCalledWith(expect.objectContaining({ message: 'list delete', list: 'activities', trigger: 'long-press' }));
        expect(result.current.open).toBe(false);
    });

    it('closes on request', () => {
        const { result } = renderHook(() => useLongPressDelete('workouts'));
        act(() => result.current.onLongPress());
        act(() => result.current.close());
        expect(result.current.open).toBe(false);
    });

    it('closes by itself after 5 s', () => {
        const { result } = renderHook(() => useLongPressDelete('workouts'));
        act(() => result.current.onLongPress());
        act(() => {
            jest.advanceTimersByTime(DELETE_ACTION_TIMEOUT_MS);
        });
        expect(result.current.open).toBe(false);
    });
});
