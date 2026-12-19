import { renderHook } from '@testing-library/react-native';
import { useRideSwipeProtection } from './useRideSwipeProtection';

jest.mock('./useRideBackHandler', () => ({ useRideBackHandler: jest.fn() }));

const mockShowFeedback = jest.fn();
const mockUseRideGestures = jest.fn();
const mockUseSwipeLockGesture = jest.fn();
const mockCompose = jest.fn();

jest.mock('../../../hooks', () => ({
    useRideGestures: (options: any) => mockUseRideGestures(options),
    useSwipeLockGesture: (params: any) => mockUseSwipeLockGesture(params),
    composeSwipeGestures: (...args: any[]) => mockCompose(...args),
}));

const service = {
    onToggleSwipeLock: jest.fn(),
    onUndoStepBurst: jest.fn(),
    onUndoLoadBurst: jest.fn(),
};
const refService: any = { current: service };

describe('useRideSwipeProtection', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseRideGestures.mockReturnValue({
            gesture: 'pan', feedback: { visible: false, message: '' }, showFeedback: mockShowFeedback, loadIncrement: 2,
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
});
