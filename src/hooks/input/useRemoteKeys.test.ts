import { renderHook } from '@testing-library/react-native';
import { NativeModules } from 'react-native';
import { useRemoteKeys, REMOTE_KEY_EVENT } from './useRemoteKeys';

const mockRemove = jest.fn();
const mockAddListener = jest.fn();

jest.mock('react-native/Libraries/EventEmitter/NativeEventEmitter', () => ({
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
        addListener: (event: string, listener: (e: any) => void) => mockAddListener(event, listener),
    })),
}));

const setCaptureDirectionKeys = jest.fn();

describe('useRemoteKeys', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAddListener.mockReturnValue({ remove: mockRemove });
        NativeModules.RemoteKeys = { setCaptureDirectionKeys };
    });

    afterEach(() => {
        delete NativeModules.RemoteKeys;
    });

    it('reports the keys sent by the native module, to the latest callback', () => {
        const first = jest.fn();
        const second = jest.fn();
        const { rerender } = renderHook(({ onKey }: any) => useRemoteKeys(onKey), { initialProps: { onKey: first } });

        expect(mockAddListener).toHaveBeenCalledWith(REMOTE_KEY_EVENT, expect.any(Function));
        rerender({ onKey: second });
        mockAddListener.mock.calls[0][1]({ key: 'up', repeatCount: 0 });

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledWith({ key: 'up', repeatCount: 0 });
        expect(mockAddListener).toHaveBeenCalledTimes(1);
    });

    it('stops listening on unmount', () => {
        const { unmount } = renderHook(() => useRemoteKeys(jest.fn()));
        unmount();
        expect(mockRemove).toHaveBeenCalledTimes(1);
    });

    it('captures the direction keys while asked to, and releases them again', () => {
        const { rerender, unmount } = renderHook(
            ({ capture }: any) => useRemoteKeys(jest.fn(), { captureDirectionKeys: capture }),
            { initialProps: { capture: true } }
        );
        expect(setCaptureDirectionKeys).toHaveBeenLastCalledWith(true);

        rerender({ capture: false });
        expect(setCaptureDirectionKeys).toHaveBeenLastCalledWith(false);

        rerender({ capture: true });
        unmount();
        expect(setCaptureDirectionKeys).toHaveBeenLastCalledWith(false);
    });

    it('neither listens nor captures while disabled', () => {
        renderHook(() => useRemoteKeys(jest.fn(), { enabled: false, captureDirectionKeys: true }));

        expect(mockAddListener).not.toHaveBeenCalled();
        expect(setCaptureDirectionKeys).not.toHaveBeenCalledWith(true);
    });

    it('does nothing without the native module (iOS, or an older Android binary)', () => {
        delete NativeModules.RemoteKeys;
        const { unmount } = renderHook(() => useRemoteKeys(jest.fn(), { captureDirectionKeys: true }));
        unmount();

        expect(mockAddListener).not.toHaveBeenCalled();
        expect(setCaptureDirectionKeys).not.toHaveBeenCalled();
    });
});
