import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { flushLogs } from '../../services';
import { getUIBinding } from '../../bindings/ui';

/** How long the app waits for onAppExit() and the log flush before it closes anyway. */
export const EXIT_TIMEOUT_MS = 5000;

interface UseExitOnBackProps {
    onAppExit: () => Promise<unknown>;
    logEvent: (event: { message: string }) => void;
}

const settleWithin = (promise: Promise<unknown>, ms: number): Promise<unknown> => Promise.race([
    promise.catch(() => undefined),
    new Promise(resolve => setTimeout(resolve, ms)),
]);

/**
 * Android only: Back that reaches the app (on a main page) closes it.
 *
 * The app closes itself with quit(), while it is still in front - like the exit icon. Android's
 * default Back put it in the background at once, where flushLogs() stalled (its timeout and the
 * network wait for the app to come back), so quit() only ran when the app was opened again, and
 * closed it right away.
 *
 * onAppExit() and the log flush get EXIT_TIMEOUT_MS; then the app closes anyway, so a step that
 * never settles can't keep it open. A second Back while it is closing changes nothing.
 */
export const useExitOnBack = ({ onAppExit, logEvent }: UseExitOnBackProps): void => {
    const refExiting = useRef(false);
    const refOnAppExit = useRef(onAppExit);
    refOnAppExit.current = onAppExit;

    useEffect(() => {
        if (Platform.OS !== 'android') return;

        const exit = async () => {
            // best-effort: quit() can end in a hard process kill (see UIBinding.quit()), which
            // would otherwise drop onAppExit()'s own log lines along with whatever else is still
            // queued in the batch - so the logs are flushed right before it
            await settleWithin(refOnAppExit.current().then(() => flushLogs()), EXIT_TIMEOUT_MS);
            // without a process kill (no ExitModule), the app only goes to the background, and
            // Back has to work again when it comes back
            refExiting.current = false;
            getUIBinding().quit();
        };

        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            logEvent({ message: 'hardwareBackPress received' });
            if (!refExiting.current) {
                refExiting.current = true;
                exit().catch(() => { refExiting.current = false; });
            }
            return true;
        });

        return () => sub.remove();
    }, [logEvent]);
};
