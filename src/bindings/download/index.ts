import RNFS from 'react-native-fs';
import { Platform } from 'react-native'
import { EventEmitter } from 'events';
import { createDownloadTask, getExistingDownloadTasks } from '@kesha-antonov/react-native-background-downloader';
import path from 'path-browserify';
import { IDownloadManager, IDownloadSession, DownloadProps, PartState } from 'incyclist-services';
import { EventLogger } from 'gd-eventlog';

const moduleLogger = (): EventLogger => new EventLogger('MobileDownload');

// logging itself must never throw
const logError = (err: any, fn: string, logger: EventLogger = moduleLogger()): void => {
    try {
        logger.logEvent({message: 'error', fn, error: scrubLogText(String(err?.message ?? err)), stack: err?.stack});
    } catch {
        // nothing left to report to
    }
};

/**
 * Builds a `video://` URL for a given file path, using the correct number of
 * slashes depending on whether the path is absolute or relative.
 *
 * Mirrors `buildVideoUrl()` in `incyclist-services` (services/src/routes/base/parsers/utils.ts) —
 * kept as a local copy here since this file is always given an OS-absolute
 * path (fileName is destination on the device filesystem) and the two
 * packages don't currently share this helper across the npm boundary.
 *
 * - Windows absolute paths (`C:\path` / `C:/path`) have no leading slash of
 *   their own, so the prefix needs all 3 slashes explicitly: `video:///C:\path`
 * - Unix absolute paths (`/path`) already contribute their own leading slash,
 *   so only 2 explicit slashes are needed: `video://` + `/path` = `video:///path`
 * - Relative paths use 2 explicit slashes and contribute no leading slash of
 *   their own: `video://./path`
 */
export const buildVideoUrl = (filePath: string): string => {
    try {
        if (filePath.startsWith('/')) {
            return `video://${filePath}`;
        }
        if (/^[A-Za-z]:[/\\]/.test(filePath)) {
            return `video:///${filePath}`;
        }
        return `video://${filePath}`;
    }
    catch (err: any) {
        logError(err, 'buildVideoUrl');
        return '';
    }
}

/** How long the size check of a leftover temp file waits for the server before downloading anyway. */
const REMOTE_SIZE_TIMEOUT_MS = 10 * 1000;

/** Android 16: from here on the download library uses its own downloader on Android. */
const ANDROID_OWN_DOWNLOADER_API_LEVEL = 36;

/**
 * Whether the size of a temp file shows how much of it has been downloaded.
 *
 * Below Android 16, @kesha-antonov/react-native-background-downloader (4.5.4) downloads through
 * Android's DownloadManager, which reserves the full file size before writing the first byte. From
 * Android 16 on it uses its own downloader, which grows the file as data arrives. On iOS the
 * finished download is only moved to the destination once it is complete.
 */
const tempFileSizeShowsProgress = (): boolean => {
    if (Platform.OS !== 'android') return true;

    const apiLevel = Number(Platform.Version);
    return apiLevel >= ANDROID_OWN_DOWNLOADER_API_LEVEL;
};

const PRIVATE_IPV4 = /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/;

const isPrivateHost = (host: string): boolean => {
    try {
        const h = host.toLowerCase().replace(/^\[|\]$/g, '');
        return h === 'localhost' || h.endsWith('.local') || PRIVATE_IPV4.test(h)
            || h === '::1' || /^(fc|fd|fe80)/.test(h) || (!h.includes('.') && !h.includes(':'));
    }
    catch (err: any) {
        logError(err, 'isPrivateHost');
        return true; // unknown host: treat as private so that it is not logged
    }
};

/**
 * Returns a form of a URL that is safe to write to logs: no query string, fragment or userinfo.
 * For http(s) URLs on private/loopback hosts (e.g. the local-link media listener, whose URL carries
 * a media token and the LAN address) the host is omitted too and only the path shape is kept,
 * without the handle value: `/v/<redacted>`.
 */
export const toLogSafeUrl = (url: string | undefined): string => {
    try {
        if (!url) return '';
        const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url);
        if (!m) return url.split(/[?#]/)[0];
        const scheme = m[1].toLowerCase();
        const host = m[2].slice(m[2].lastIndexOf('@') + 1);
        const hostname = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
        const pathname = m[3];
        if ((scheme === 'http' || scheme === 'https') && isPrivateHost(hostname)) {
            const segments = pathname.split('/').filter(Boolean);
            return segments.length === 0 ? '/' : '/' + [segments[0], ...segments.slice(1).map(() => '<redacted>')].join('/');
        }
        return `${scheme}://${host}${pathname}`;
    }
    catch (err: any) {
        logError(err, 'toLogSafeUrl');
        return '';
    }
};

/** Replaces URLs (and stray `t=` token values) in free text, e.g. an error message, by their log-safe form. */
export const scrubLogText = (text: string): string => {
    try {
        return text
            .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"<>)\]]+/gi, (u) => toLogSafeUrl(u))
            .replace(/([?&;\s]t=)[^&\s'"]+/g, '$1<redacted>');
    }
    catch {
        // not logged here: logError scrubs its text with this function
        return '';
    }
};

// Android DownloadManager.ERROR_INSUFFICIENT_SPACE
const ANDROID_ERROR_INSUFFICIENT_SPACE = 1006;
const OUT_OF_SPACE_TEXT = /ENOSPC|no space|not enough (space|storage)|out of space|NSFileWriteOutOfSpace/i;

/**
 * Makes a failed transfer recognisable as "the device is full": the native layers report that
 * differently (an Android error code, an ENOSPC errno text, an iOS NSFileWriteOutOfSpace error),
 * and the caller classifies on the message only.
 */
export const toDownloadError = (error: unknown, errorCode?: number): Error => {
    try {
        const raw = typeof error === 'string' ? error : (error as Error | undefined)?.message ?? '';
        // the native message may embed the request URL (media token, LAN address): it gets logged/emitted
        const message = scrubLogText(raw);
        if (errorCode === ANDROID_ERROR_INSUFFICIENT_SPACE && !OUT_OF_SPACE_TEXT.test(message))
            return new Error(`no space left on device (code ${errorCode}) ${message}`.trim());
        if (error instanceof Error && message === raw) return error;
        return new Error(message);
    }
    catch (err: any) {
        logError(err, 'toDownloadError');
        return new Error('download failed');
    }
};

/** A video is downloaded to `<video><PART_SUFFIX>` and moved to its name once it is complete. */
const PART_SUFFIX = '.part';

/** How long the app launch waits for the downloads of an earlier app run. */
const RESTORE_TIMEOUT_MS = 3 * 1000;

/** The id a download has in the download library. */
const getDownloadId = (fileName: string): string => path.parse(fileName).name;

type DownloadTask = ReturnType<typeof createDownloadTask>;

/**
 * A download of an earlier app run. Without a task, it is complete and its temp file only has to be
 * moved into place.
 */
export interface RestoredDownload {
    task?: DownloadTask;
}

export class MobileDownloadSession extends EventEmitter implements IDownloadSession {
    private task?: DownloadTask;
    private lastUpdate: number = 0;
    private lastBytes: number = 0;
    private stopped: boolean = false;
    private logger = new EventLogger('MobileDownloadSession')
    // Download to a temp path rather than the real destination directly.
    //
    // @kesha-antonov/react-native-background-downloader (v4.5.4, still present on
    // its main branch as of this writing) has a bug where its native stopTask()
    // helper (RNBackgroundDownloaderModuleImpl.kt) is invoked both for genuine
    // cancellation *and* on the successful-completion path (after the
    // MediaScannerConnection.scanFile callback) - and stopTask() unconditionally
    // calls DownloadManager.remove(downloadId), which per its documented contract
    // deletes the underlying file. Every "successful" download this library
    // routes through Android's DownloadManager therefore gets its own file
    // deleted ~130ms after completion.
    //
    // We can't patch the library (would need patch-package for every install and
    // every user hitting the same bug), so instead we decouple the physical file
    // from DownloadManager's bookkeeping entirely: download to a temp path that
    // DownloadManager knows about and is free to delete, then move the finished
    // file to the real destination ourselves in the 'done' handler. By the time
    // the buggy cleanup runs, the temp path is already empty/gone and the real
    // bytes live somewhere DownloadManager has no record of.
    private readonly tempFileName: string;
    /** the id of the download in the download library, which survives an app restart */
    public readonly id: string;
    private readonly logUrl: string;

    private progressLoggedAt = 0;
    private finalizing = false;

    constructor(private url: string, private fileName: string, private restored?: RestoredDownload) {
        super();
        this.tempFileName = `${fileName}${PART_SUFFIX}`;
        this.id = getDownloadId(fileName);
        this.logUrl = toLogSafeUrl(url);
    }

    protected logError(err: any, fn: string): void {
        logError(err, `MobileDownloadSession.${fn}`, this.logger);
    }

    // An 'error' event without a listener (or a throwing listener) must never escape into the
    // native callback that triggered it.
    private safeEmit(event: string, ...args: any[]): void {
        try {
            if (event === 'error' && this.listenerCount('error') === 0) {
                this.logError(args[0], 'emit.unhandled-error');
                return;
            }
            this.emit(event, ...args);
        }
        catch (err: any) {
            this.logError(err, `emit.${event}`);
        }
    }

    public start(): void {
        try {
            this.logger.logEvent({message: 'DownloadSession start', url: this.logUrl})

            if (this.restored) {
                this.continueRestored(this.restored);
                return;
            }

            if (this.task) {
                this.startTask();
                return;
            }

            const videoDir = path.parse(this.fileName).dir

            RNFS.mkdir(videoDir)
                .then(() => this.isTempFileComplete())
                .then((complete) => this.onDirReady(complete))
                .catch((err) => {
                    this.logError(err, 'start.mkdir');
                    this.safeEmit('error', toDownloadError(err));
                });
        }
        catch (err: any) {
            this.logError(err, 'start');
            this.safeEmit('error', toDownloadError(err));
        }
    }

    // Picks up a download of an earlier app run. This never starts a new transfer: whether to
    // download again is decided by incyclist-services.
    private continueRestored({ task }: RestoredDownload): void {
        if (task?.state === 'FAILED') {
            this.safeEmit('error', new Error('download failed'));
            return;
        }

        if (task) {
            this.task = task;
            this.attachHandlers(task);
        }

        // the 'done' of a task that finished before the handlers were attached is not repeated
        if (!task || task.state === 'DONE') {
            this.logger.logEvent({message: 'DownloadSession found completed download', url: this.logUrl, fileName: this.tempFileName})
            this.finalizeDownload().catch((err: any) => this.logError(err, 'continueRestored'));
            return;
        }

        this.logger.logEvent({message: 'DownloadSession continues running download', url: this.logUrl, fileName: this.tempFileName})
        this.safeEmit('started');
    }

    private onDirReady(tempFileComplete: boolean): Promise<void> | void {
        if (this.stopped) return;

        if (tempFileComplete) {
            this.logger.logEvent({message: 'DownloadSession found completed download', url: this.logUrl, fileName: this.tempFileName})
            // finalizeDownload() reports its own failures as 'error'; returning it keeps
            // the promise in this chain rather than leaving it floating
            return this.finalizeDownload();
        }

        this.task = createDownloadTask({
            id: this.id,
            url: this.url,
            destination: this.tempFileName,
            metadata: {},
            isAllowedOverRoaming: true,
            isAllowedOverMetered: true,
        })

        this.startTask();
    }

    public stop(): void {
        try {
            this.logger.logEvent({message: 'DownloadSession stop', url: this.logUrl})
            this.stopped = true;
            if (this.task) {
                this.task.stop();
            }
        }
        catch (err: any) {
            this.logError(err, 'stop');
        }
        this.removeTempFile();
        this.safeEmit('stopped')
    }

    private attachHandlers(task: DownloadTask): void {
        task
            .begin(() => this.onBegin())
            .progress((p: { bytesDownloaded: number, bytesTotal: number }) => this.onProgress(p))
            .done(() => this.onDone())
            .error((e: { error: string, errorCode: number }) => this.onError(e))
    }

    private startTask(): void {
        try {
            if (!this.task) return;

            this.attachHandlers(this.task);

            this.logger.logEvent({message: 'DownloadSession start download', url: this.logUrl})

            this.task.start()
        }
        catch (err: any) {
            this.logError(err, 'startTask');
            this.safeEmit('error', toDownloadError(err));
        }
    }

    private onBegin(): void {
        try {
            this.logger.logEvent({message: 'DownloadSession download has started', url: this.logUrl})
            if (this.stopped) return;
            this.safeEmit('started');
        }
        catch (err: any) {
            this.logError(err, 'onBegin');
        }
    }

    private onProgress(p: { bytesDownloaded: number, bytesTotal: number }): void {
        try {
            const { bytesDownloaded, bytesTotal } = p;
            if (this.stopped) return;

            const now = Date.now();
            let speed = '0.0 MB/s';
            if (this.lastUpdate > 0) {
                const duration = (now - this.lastUpdate) / 1000;
                if (duration > 0) {
                    const bps = (bytesDownloaded - this.lastBytes) / duration;
                    speed = `${(bps / 1024 / 1024).toFixed(1)} MB/s`;
                }
            }
            this.lastUpdate = now;
            this.lastBytes = bytesDownloaded;

            const pct = bytesTotal > 0
                ? ((bytesDownloaded / bytesTotal) * 100).toFixed(1)
                : '0.0';

            // log progress only every 10 seconds
            if (now - this.progressLoggedAt > 10000) {
                this.logger.logEvent({message: 'DownloadSession progress', pct, speed, bytesDownloaded})
                this.progressLoggedAt = now
            }
            this.safeEmit('progress', pct, speed, bytesDownloaded);
        }
        catch (err: any) {
            this.logError(err, 'onProgress');
        }
    }

    private onDone(): void {
        try {
            this.logger.logEvent({message: 'DownloadSession done', url: this.logUrl})
            if (this.stopped) return;
            this.finalizeDownload().catch((err: any) => this.logError(err, 'onDone'));
        }
        catch (err: any) {
            this.logError(err, 'onDone');
        }
    }

    private onError(e: { error: string, errorCode: number }): void {
        try {
            const { error, errorCode } = e;
            this.logger.logEvent({message: 'DownloadSession error', url: this.logUrl, error: scrubLogText(String(error)), errorCode})
            if (this.stopped) return;
            this.safeEmit('error', toDownloadError(error, errorCode));
        }
        catch (err: any) {
            this.logError(err, 'onError');
        }
    }

    // A download can be complete on disk without ever having been moved into
    // place. If the app is swiped away while downloading, its process is kept
    // alive only by the downloader's foreground service - and Android kills it
    // ("remove task") the moment that service ends, i.e. right after the
    // library reports 'done' and before finalizeDownload() gets to move the
    // file. The route is then still "not downloaded", and pressing Download
    // again would fetch the whole video a second time. So before starting a
    // download, a temp file that already has the full size is finalized
    // instead. Any failure to tell (offline, no Content-Length, ...) falls
    // back to downloading as before.
    //
    // Only where the temp file's size reflects the bytes actually written:
    // below Android 16 the library downloads through Android's DownloadManager,
    // which reserves the file's full size before the first byte is written
    // (posix_fallocate), so a download at 5% already has the final size.
    private async isTempFileComplete(): Promise<boolean> {
        if (!tempFileSizeShowsProgress()) return false;

        try {
            if (!(await RNFS.exists(this.tempFileName))) return false;

            const [stat, expectedBytes] = await Promise.all([
                RNFS.stat(this.tempFileName),
                this.getRemoteSize(),
            ]);
            const actualBytes = Number(stat.size);
            const complete = expectedBytes !== undefined && actualBytes === expectedBytes;
            if (!complete) {
                this.logger.logEvent({message: 'DownloadSession temp file incomplete', url: this.logUrl, actualBytes, expectedBytes})
            }
            return complete;
        }
        catch {
            return false;
        }
    }

    private async getRemoteSize(): Promise<number | undefined> {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REMOTE_SIZE_TIMEOUT_MS);
        try {
            const response = await fetch(this.url, { method: 'HEAD', signal: controller.signal });
            if (!response.ok) return undefined;

            const length = Number(response.headers.get('content-length'));
            return Number.isFinite(length) && length > 0 ? length : undefined;
        }
        finally {
            clearTimeout(timeout);
        }
    }

    // A stopped transfer must not leave its partial file behind: only the destination is known to
    // the caller, so the temp file is ours to remove.
    private removeTempFile(): void {
        try {
            RNFS.unlink(this.tempFileName).catch(() => { /* nothing was written yet */ });
        }
        catch (err: any) {
            this.logError(err, 'removeTempFile');
        }
    }

    // Relocates the completed download from the temp path to the real
    // destination - see the comment on `tempFileName` above for why this is
    // necessary. Deterministic (not a race against the library's cleanup
    // timing), since DownloadManager only ever knows about the temp path.
    private async finalizeDownload(): Promise<void> {
        // a second run would remove the file that the first one has just moved into place
        if (this.finalizing) return;
        this.finalizing = true;

        try {
            // A previous attempt may have already left a file at the real
            // destination (the old direct-download code implicitly overwrote
            // it) - remove it first so re-downloads still behave as a clean
            // overwrite.
            if (await RNFS.exists(this.fileName)) {
                await RNFS.unlink(this.fileName);
            }

            await RNFS.moveFile(this.tempFileName, this.fileName);

            this.logger.logEvent({message: 'DownloadSession finalized', url: this.logUrl, fileName: this.fileName})
            this.safeEmit('done', buildVideoUrl(this.fileName));
        }
        catch (err: any) {
            this.logError(err, 'finalizeDownload');
            this.safeEmit('error', toDownloadError(err));
        }
    }
}

export class MobileDownloadManager implements IDownloadManager {
    protected logger = new EventLogger('DownloadManager')
    /** the tasks of an earlier app run that no session has claimed yet, by download id */
    private readonly restoredTasks = new Map<string, DownloadTask>();
    /** the files that getPartState() reported as complete and that still have to be moved into place */
    private readonly completeFiles = new Set<string>();
    private restoring?: Promise<void>;

    /**
     * Reconnects to the downloads that iOS carried on with while the app was not running, so that
     * restoreSession() and getPartState() know them. Has to be called before the routes are loaded.
     *
     * On iOS the system runs the transfer, but only hands over a finished file once the app has
     * recreated its background URLSession. The download library does that on its first use, so
     * without this call a finished download stays in a system folder until another one is started.
     *
     * Never rejects, and stops waiting after RESTORE_TIMEOUT_MS, as the app launch waits for it.
     */
    public async restoreDownloads(): Promise<void> {
        if (Platform.OS !== 'ios') return;

        // once per app run: asking the library again would return the tasks that are already claimed
        this.restoring ??= this.restoreTasks();

        let timeout: ReturnType<typeof setTimeout> | undefined;
        const timedOut = new Promise<void>((resolve) => {
            timeout = setTimeout(() => {
                this.logger.logEvent({message: 'DownloadManager restoreDownloads timed out'});
                resolve();
            }, RESTORE_TIMEOUT_MS);
        });
        await Promise.race([this.restoring, timedOut]);
        clearTimeout(timeout);
    }

    private async restoreTasks(): Promise<void> {
        try {
            const tasks = await this.discardCancelledTasks(await getExistingDownloadTasks());
            tasks.forEach((task) => this.restoredTasks.set(task.id, task));
            this.logger.logEvent({message: 'DownloadManager restoreDownloads', ids: [...this.restoredTasks.keys()]})
        }
        catch (err: any) {
            logError(err, 'MobileDownloadManager.restoreDownloads', this.logger);
        }
    }

    // The app never pauses a download: iOS cancelled it because the user force-quit the app. Left
    // alone it would clash with a new download of the same video, which has the same id.
    //
    // For such a download the library (4.5.4) creates a suspended replacement task, which it has lost
    // track of by the time stop() is called. iOS would start that task as soon as the app is closed,
    // and download the video a second time. The library cancels the tasks it does not know whenever
    // it is asked for the existing ones, so it is asked again.
    private async discardCancelledTasks(tasks: DownloadTask[]): Promise<DownloadTask[]> {
        const isCancelled = (task: DownloadTask) => task.state === 'PAUSED';
        const cancelled = tasks.filter(isCancelled);
        if (cancelled.length === 0) return tasks;

        this.logger.logEvent({message: 'DownloadManager discards cancelled downloads', ids: cancelled.map(({ id }) => id)})
        await Promise.all(cancelled.map((task) => this.stopTask(task)));

        const remaining = await getExistingDownloadTasks();
        return remaining.filter((task) => !isCancelled(task));
    }

    private async stopTask(task: DownloadTask): Promise<void> {
        try {
            await task.stop();
        }
        catch (err: any) {
            logError(err, 'MobileDownloadManager.stopTask', this.logger);
        }
    }

    /** Hands out a restored task once. A failed one is not handed out: there is nothing to continue. */
    private claimTask(id: string): DownloadTask | undefined {
        const task = this.restoredTasks.get(id);
        this.restoredTasks.delete(id);
        return task?.state === 'FAILED' ? undefined : task;
    }

    /** Whether a download goes on while the app is not running. Android: not supported yet. */
    public supportsResume(): boolean {
        return Platform.OS === 'ios';
    }

    /**
     * Returns a session that continues the download of an earlier app run, or undefined if the
     * system has no task for it (any more). The session has to be started to emit its events.
     */
    public restoreSession(sessionId: string, file: string): IDownloadSession | undefined {
        const task = this.claimTask(sessionId);
        return task ? new MobileDownloadSession('', file, { task }) : undefined;
    }

    /**
     * On iOS the library only writes the temp file of a download once it is complete, so there is no
     * need to compare sizes. Android: not supported yet.
     */
    public async getPartState(file: string, _url: string): Promise<PartState> {
        if (Platform.OS !== 'ios') return 'unknown';

        // relevant if restoreDownloads() timed out: a late answer still prevents a second transfer
        await this.restoring;

        const id = getDownloadId(file);
        const state = this.restoredTasks.get(id)?.state;
        if (state && state !== 'DONE' && state !== 'FAILED') return 'partial';

        // the task has ended, only its file matters from here on
        this.restoredTasks.delete(id);
        if (!(await RNFS.exists(`${file}${PART_SUFFIX}`))) return 'missing';

        this.completeFiles.add(file);
        return 'complete';
    }

    /** Discards an unfinished download, including the transfer if the system still runs it. */
    public async deletePart(file: string): Promise<void> {
        this.completeFiles.delete(file);

        const task = this.claimTask(getDownloadId(file));
        if (task) await this.stopTask(task);

        const partFile = `${file}${PART_SUFFIX}`;
        if (await RNFS.exists(partFile)) await RNFS.unlink(partFile);
    }

    // What an earlier app run left of a download, if there is something to continue
    private getRestoredDownload(fileName: string): RestoredDownload | undefined {
        const task = this.claimTask(getDownloadId(fileName));
        if (this.completeFiles.delete(fileName)) return {};
        return task ? { task } : undefined;
    }

    public createSession(url: string, fileName: string, _props?: DownloadProps): IDownloadSession {
        try {
            this.logger.logEvent({message: 'DownloadManager createSession', url: toLogSafeUrl(url), fileName})
        }
        catch (err: any) {
            logError(err, 'MobileDownloadManager.createSession', this.logger);
        }
        // the session constructor only derives strings; it is the one place that has no safe fallback
        return new MobileDownloadSession(url, fileName, this.getRestoredDownload(fileName));
    }

    /** a download is written to `<file>.part` and moved to its name when it is complete */
    public hasPartFile(): boolean {
        return true;
    }

    public async getFreeSpace(volumePath?: string): Promise<number | undefined> {
        try {
            // react-native-fs reports the volume of the app's storage, which is where the videos go
            const info = await RNFS.getFSInfo();
            const free = info?.freeSpace;
            this.logger.logEvent({message: 'DownloadManager getFreeSpace', path: volumePath, freeBytes: free})
            return typeof free === 'number' && free >= 0 ? free : undefined;
        }
        catch (err: any) {
            logError(err, 'MobileDownloadManager.getFreeSpace', this.logger);
            return undefined;
        }
    }

    public getVideoDir(): string {
        try {
            this.logger.logEvent({message: 'DownloadManager getVideoDir'})
            return getDownloadVideoDir()
        }
        catch (err: any) {
            logError(err, 'MobileDownloadManager.getVideoDir', this.logger);
            return ''
        }
    }
}


export const getDownloadVideoDir = ():string =>  {
    try {
        const logger = new EventLogger('DownloadManager')

        const videoDir = (Platform.OS === 'android'
            ? RNFS.ExternalDirectoryPath
            : RNFS.DocumentDirectoryPath) + '/videos'

        logger.logEvent({message: 'getDownloadVideoDir', platform: Platform.OS, videoDir})
        return videoDir
    }
    catch (err: any) {
        logError(err, 'getDownloadVideoDir')
        return ''
    }
}
