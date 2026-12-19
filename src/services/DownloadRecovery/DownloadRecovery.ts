import { getRouteList, RouteInfo } from 'incyclist-services';
import { EventLogger } from 'gd-eventlog';
import { getDownloadId, MobileDownloadManager } from '../../bindings/download';

type DownloadRestorer = Pick<MobileDownloadManager, 'restoreDownloads'>;

const logger = new EventLogger('DownloadRecovery');

// The downloads of an earlier app run are handed over once per JS runtime, but the app root can be
// mounted more than once in it.
let started = false;

const isDownloadOf = (description: RouteInfo | undefined, downloadId: string): boolean => {
    if (!description?.hasVideo || description.isLocal || description.isDownloaded) return false;

    const url = description.downloadUrl || description.videoUrl;
    return !!url && getDownloadId(url) === downloadId;
};

const recoverDownload = async (downloadId: string): Promise<void> => {
    try {
        const routeList = getRouteList();
        const route = routeList.getVisibleRoutes().find(({ description }) => isDownloadOf(description, downloadId));
        const routeId = route?.description?.id;
        if (!routeId) {
            logger.logEvent({ message: 'download not recovered', downloadId, reason: 'no matching route' });
            return;
        }

        // the card stores the location of the video in the route details, so they have to be loaded
        await routeList.getRouteDetails(routeId);
        const card = routeList.getCard(routeId);
        if (!card?.getRouteData()) {
            logger.logEvent({ message: 'download not recovered', downloadId, routeId, reason: 'no route details' });
            return;
        }

        logger.logEvent({ message: 'recovering download', downloadId, routeId });
        card.download();
    }
    catch (err: any) {
        logger.logEvent({ message: 'error', fn: 'recoverDownload', downloadId, error: err?.message, stack: err?.stack });
    }
};

/**
 * Continues the route video downloads that the system carried on with, or finished, while the app
 * was not running (iOS only, see MobileDownloadManager.restoreDownloads).
 *
 * Each one is "downloaded" again through its route card, which shows the progress and marks the
 * route as downloaded. The download manager continues the existing download in that case, so nothing
 * is transferred twice. To be called after onAppLaunch(), which starts loading the routes. Never
 * throws.
 */
export const recoverDownloads = async (downloadManager?: DownloadRestorer): Promise<void> => {
    if (started || !downloadManager) return;
    started = true;

    try {
        const routeList = getRouteList();
        // while the list is loading, preload() returns the running request
        const routesLoaded = routeList.isStillLoading() ? routeList.preload()?.wait() : undefined;

        const downloadIds = await downloadManager.restoreDownloads();
        if (downloadIds.length === 0) return;

        await routesLoaded;
        for (const downloadId of downloadIds) {
            await recoverDownload(downloadId);
        }
    }
    catch (err: any) {
        logger.logEvent({ message: 'error', fn: 'recoverDownloads', error: err?.message, stack: err?.stack });
    }
};
