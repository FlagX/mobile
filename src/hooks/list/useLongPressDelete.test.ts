import { renderHook, act } from '@testing-library/react-native';
import { BackHandler, Platform } from 'react-native';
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

    it('adds nothing to the row and the Delete action on a phone', () => {
        const { result } = renderHook(() => useLongPressDelete('routes'));
        expect(result.current.tvRowProps).toEqual({});
        expect(result.current.tvDeleteAreaProps).toEqual({});
        expect(result.current.focusDelete).toBe(false);
    });

    describe('on a TV', () => {
        const holdOk = (props: any) => props.onAccessibilityAction({ nativeEvent: { actionName: 'longpress' } });

        beforeEach(() => {
            jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        it('opens while OK is held, and closes when the focus leaves Delete, not by itself', () => {
            const { result } = renderHook(() => useLongPressDelete('routes'));
            act(() => holdOk(result.current.tvRowProps));
            act(() => {
                jest.advanceTimersByTime(DELETE_ACTION_TIMEOUT_MS * 2);
            });
            expect(result.current.open).toBe(true);
            expect(result.current.focusDelete).toBe(true);

            act(() => result.current.tvDeleteAreaProps.onBlur?.({} as any));
            expect(result.current.open).toBe(false);
        });

        it('offers nothing for a row that can not be deleted', () => {
            const { result } = renderHook(() => useLongPressDelete('routes', false));
            expect(result.current.tvRowProps).toEqual({});
        });
    });

    it('closes on Back on a TV, instead of leaving the page', () => {
        const isTV = jest.spyOn(Platform, 'isTV', 'get').mockReturnValue(true);
        const remove = jest.fn();
        const addEventListener = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove } as any);
        const { result } = renderHook(() => useLongPressDelete('routes'));
        expect(addEventListener).not.toHaveBeenCalled();

        act(() => result.current.onLongPress());
        let handled: boolean | null | undefined;
        act(() => { handled = addEventListener.mock.calls[0][1](); });

        expect(handled).toBe(true);
        expect(result.current.open).toBe(false);
        expect(result.current.tvRowProps.hasTVPreferredFocus).toBe(true);
        expect(remove).toHaveBeenCalledTimes(1);
        addEventListener.mockRestore();
        isTV.mockRestore();
    });
});
