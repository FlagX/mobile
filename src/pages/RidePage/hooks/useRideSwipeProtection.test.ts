import { renderHook } from '@testing-library/react-native';
import { useRideSwipeProtection } from './useRideSwipeProtection';

jest.mock('./useRideBackHandler', () => ({ useRideBackHandler: jest.fn() }));

const mockShowFeedback = jest.fn();
const mockUseRideGestures = jest.fn();
const mockUseSwipeLockGesture = jest.fn();
const mockCompose = jest.fn();
const mockUseRemoteKeys = jest.fn();
const mockOnRemoteDirection = jest.fn();

jest.mock('../../../hooks', () => ({
    useRideGestures: (options: any) => mockUseRideGestures(options),
    useSwipeLockGesture: (params: any) => mockUseSwipeLockGesture(params),
    composeSwipeGestures: (...args: any[]) => mockCompose(...args),
    useRemoteKeys: (onKey: any, options: any) => mockUseRemoteKeys(onKey, options),
}));

const service = {
    onMenuOpen: jest.fn(),
    onMenuClose: jest.fn(),
    onToggleSwipeLock: jest.fn(),
    onUndoStepBurst: jest.fn(),
    onUndoLoadBurst: jest.fn(),
    onPause: jest.fn(),
    onResume: jest.fn(),
    isWorkoutAttached: jest.fn(() => false),
};
const refService: any = { current: service };

describe('useRideSwipeProtection', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseRideGestures.mockReturnValue({
            gesture: 'pan', feedback: { visible: false, message: '' }, showFeedback: mockShowFeedback, loadIncrement: 2,
            onRemoteDirection: mockOnRemoteDirection,
        });
        mockUseSwipeLockGesture.mockReturnValue({ gesture: 'lock' });
        mockCompose.mockReturnValue('composed');
    });

    it('passes the persisted lock to the pan and the lock gesture', () => {
        renderHook(() => useRideSwipeProtection({ swipeLock: { locked: true } } as any, refService));

        expect(mockUseRideGestures).toHaveBeenCalledWith({ swipesLocked: true });
        expect(mockUseSwipeLockGesture).toHaveBeenCalledWith(expect.objectContaining({ locked: true, onFeedback: mockShowFeedback }));
    });

    it('composes the two gestures, enabled once the start overlay is gone', () => {
        const { result, rerender } = renderHook(
            ({ props }: any) => useRideSwipeProtection(props, refService),
            { initialProps: { props: { startOverlayProps: {} } } }
        );
        expect(mockCompose).toHaveBeenLastCalledWith('pan', 'lock', false);
        expect(result.current.gesture).toBe('composed');

        rerender({ props: { startOverlayProps: null } });
        expect(mockCompose).toHaveBeenLastCalledWith('pan', 'lock', true);
    });

    it('defaults to unlocked before the display props are known', () => {
        renderHook(() => useRideSwipeProtection(null, refService));
        expect(mockUseRideGestures).toHaveBeenCalledWith({ swipesLocked: false });
    });

    it('forwards the lock toggle and the burst undos to the page service', () => {
        const { result } = renderHook(() => useRideSwipeProtection({} as any, refService));

        mockUseSwipeLockGesture.mock.calls[0][0].onToggle('gesture');
        result.current.onUndoStepBurst();
        result.current.onUndoLoadBurst();

        expect(service.onToggleSwipeLock).toHaveBeenCalledWith('gesture');
        expect(service.onUndoStepBurst).toHaveBeenCalledTimes(1);
        expect(service.onUndoLoadBurst).toHaveBeenCalledTimes(1);
        expect(result.current.loadIncrement).toBe(2);
    });

    describe('TV remote', () => {
        const lastRemoteKeys = () => mockUseRemoteKeys.mock.calls[mockUseRemoteKeys.mock.calls.length - 1];
        const pressKey = (key: string, repeatCount = 0) => lastRemoteKeys()[0]({ key, repeatCount });

        it('captures the direction keys while riding and maps them to the swipe actions', () => {
            renderHook(() => useRideSwipeProtection({} as any, refService));

            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: true });
            pressKey('up');
            pressKey('left');
            expect(mockOnRemoteDirection).toHaveBeenNthCalledWith(1, 'up');
            expect(mockOnRemoteDirection).toHaveBeenNthCalledWith(2, 'left');
        });

        it('opens the Ride Menu with OK, but only while OK presses nothing else', () => {
            const { rerender } = renderHook(
                ({ props }: any) => useRideSwipeProtection(props, refService),
                { initialProps: { props: {} } }
            );
            pressKey('select', 1);
            expect(service.onMenuOpen).not.toHaveBeenCalled();
            pressKey('select');
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);

            // in the menu, the hint and the start overlay, OK presses the focused button
            for (const props of [{ menuProps: {} }, { gestureHint: { visible: true }, loadButtonMode: 'power' }, { startOverlayProps: {} }]) {
                rerender({ props });
                pressKey('select');
            }
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);
            expect(service.onMenuClose).not.toHaveBeenCalled();
        });

        it('ignores the repeats of a held direction key', () => {
            renderHook(() => useRideSwipeProtection({} as any, refService));

            pressKey('down', 1);
            expect(mockOnRemoteDirection).not.toHaveBeenCalled();
        });

        it('leaves the direction keys to the focus while the start overlay is shown', () => {
            renderHook(() => useRideSwipeProtection({ startOverlayProps: {} } as any, refService));

            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: false });
            pressKey('right');
            pressKey('menu');
            expect(mockOnRemoteDirection).not.toHaveBeenCalled();
            expect(service.onMenuOpen).not.toHaveBeenCalled();
        });

        it('leaves the direction keys to the focus before the display props are known', () => {
            renderHook(() => useRideSwipeProtection(null, refService));
            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: false });
        });

        it('leaves the direction keys to the focus while the gesture hint is shown', () => {
            renderHook(() => useRideSwipeProtection({ gestureHint: { visible: true }, loadButtonMode: 'power' } as any, refService));

            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: false });
            pressKey('up');
            pressKey('menu');
            expect(mockOnRemoteDirection).not.toHaveBeenCalled();
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);
        });

        it('uses the keys although a hint is offered, if there is nothing to show in it', () => {
            const { rerender } = renderHook(
                ({ props }: any) => useRideSwipeProtection(props, refService),
                { initialProps: { props: { gestureHint: { visible: true }, loadButtonMode: 'hidden' } } }
            );
            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: true });
            pressKey('select');
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);

            // a workout always has something to show
            rerender({ props: { gestureHint: { visible: true }, loadButtonMode: 'hidden', rideType: 'Workout' } });
            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: false });
        });

        it('toggles the Ride Menu with the menu key, and leaves the keys to the menu while it is open', () => {
            const { rerender } = renderHook(
                ({ props }: any) => useRideSwipeProtection(props, refService),
                { initialProps: { props: {} } }
            );
            pressKey('menu');
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);

            rerender({ props: { menuProps: {} } });
            expect(lastRemoteKeys()[1]).toEqual({ captureDirectionKeys: false });
            pressKey('up');
            expect(mockOnRemoteDirection).not.toHaveBeenCalled();

            pressKey('menu');
            expect(service.onMenuClose).toHaveBeenCalledTimes(1);
        });

        it('ignores the repeats of a held menu key', () => {
            const { rerender } = renderHook(
                ({ props }: any) => useRideSwipeProtection(props, refService),
                { initialProps: { props: {} } }
            );
            pressKey('menu');
            rerender({ props: { menuProps: {} } });
            pressKey('menu', 1);
            pressKey('menu', 2);
            expect(service.onMenuOpen).toHaveBeenCalledTimes(1);
            expect(service.onMenuClose).not.toHaveBeenCalled();
        });

        it('pauses and resumes the ride with Play/Pause, also with the menu open', () => {
            const { rerender } = renderHook(
                ({ props }: any) => useRideSwipeProtection(props, refService),
                { initialProps: { props: { rideState: 'Active' } } }
            );
            pressKey('playPause');
            pressKey('pause');
            expect(service.onPause).toHaveBeenCalledTimes(2);
            pressKey('play');
            expect(service.onResume).not.toHaveBeenCalled();

            rerender({ props: { rideState: 'Paused', menuProps: {} } });
            pressKey('playPause');
            pressKey('play');
            expect(service.onResume).toHaveBeenCalledTimes(2);
            pressKey('pause');
            expect(service.onPause).toHaveBeenCalledTimes(2);
        });

        it('resumes with Play/Pause while the menu offers Resume, before the ride is active', () => {
            renderHook(() => useRideSwipeProtection({ rideState: 'Started', menuProps: { showResume: true } } as any, refService));
            pressKey('playPause');
            expect(service.onResume).toHaveBeenCalledTimes(1);
            expect(service.onPause).not.toHaveBeenCalled();
        });

        it('ignores the media keys while the start overlay is shown', () => {
            renderHook(() => useRideSwipeProtection({ rideState: 'Started', startOverlayProps: {} } as any, refService));
            pressKey('playPause');
            expect(service.onPause).not.toHaveBeenCalled();
        });

        it('steps through an attached workout with Fast Forward / Rewind, and does nothing without one', () => {
            renderHook(() => useRideSwipeProtection({ rideState: 'Active' } as any, refService));
            pressKey('fastForward');
            expect(mockOnRemoteDirection).not.toHaveBeenCalled();

            service.isWorkoutAttached.mockReturnValue(true);
            pressKey('fastForward');
            pressKey('rewind');
            pressKey('rewind', 1);
            expect(mockOnRemoteDirection).toHaveBeenNthCalledWith(1, 'right');
            expect(mockOnRemoteDirection).toHaveBeenNthCalledWith(2, 'left');
            expect(mockOnRemoteDirection).toHaveBeenCalledTimes(2);
            service.isWorkoutAttached.mockReturnValue(false);
        });
    });
});
