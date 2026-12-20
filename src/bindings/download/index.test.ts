import { createDownloadTask, getExistingDownloadTasks } from '@kesha-antonov/react-native-background-downloader';
import RNFS from 'react-native-fs';
import { Platform } from 'react-native';
import type { IDownloadSession } from 'incyclist-services';
import { buildVideoUrl, MobileDownloadSession, MobileDownloadManager, toDownloadError, toLogSafeUrl, scrubLogText } from './index';

jest.mock('react-native-fs', () => ({
    __esModule: true,
    default: {
        mkdir: jest.fn().mockResolvedValue(undefined),
        exists: jest.fn().mockResolvedValue(false),
        unlink: jest.fn().mockResolvedValue(undefined),
        moveFile: jest.fn().mockResolvedValue(undefined),
        stat: jest.fn().mockResolvedValue({ size: 0 }),
        getFSInfo: jest.fn(),
        ExternalDirectoryPath: '/storage/emulated/0/Android/data/com.incyclist.app/files',
        DocumentDirectoryPath: '/data/user/0/com.incyclist.app/files',
    },
}));

jest.mock('@kesha-antonov/react-native-background-downloader', () => ({
    createDownloadTask: jest.fn(),
    getExistingDownloadTasks: jest.fn(),
}));

jest.mock('react-native', () => ({
    Platform: { OS: 'android', Version: 36 },
}));

const setPlatform = (OS: string, Version: number) => {
    (Platform as { OS: string }).OS = OS;
    (Platform as { Version: number }).Version = Version;
};

const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

const headResponse = (ok: boolean, contentLength?: number) => ({
    ok,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-length' && contentLength !== undefined ? String(contentLength) : null) },
});

describe('buildVideoUrl', () => {
    test('Unix absolute path produces a 3-slash video:// URL', () => {
        const res = buildVideoUrl('/storage/emulated/0/Android/data/com.incyclist.app/files/videos/FR_Galibier_Demo.mp4');
        expect(res).toBe('video:///storage/emulated/0/Android/data/com.incyclist.app/files/videos/FR_Galibier_Demo.mp4');
    });

    test('Windows absolute path produces a 3-slash video:// URL', () => {
        const res = buildVideoUrl('C:\\Users\\user\\videos\\route.mp4');
        expect(res).toBe('video:///C:\\Users\\user\\videos\\route.mp4');
    });

    test('relative path produces a 2-slash video:// URL', () => {
        const res = buildVideoUrl('./videos/route.mp4');
        expect(res).toBe('video://./videos/route.mp4');
    });
});

describe('MobileDownloadSession', () => {
    let task: {
        begin: jest.Mock,
        progress: jest.Mock,
        done: jest.Mock,
        error: jest.Mock,
        start: jest.Mock,
        stop: jest.Mock,
    };
    let doneCallback: () => void;
    let errorCallback: (e: { error: string, errorCode: number }) => void;

    const url = 'https://cdn.example.com/routes/FR_Galibier_Demo.mp4';
    const fileName = '/storage/emulated/0/Android/data/com.incyclist.app/files/videos/FR_Galibier_Demo.mp4';
    const tempFileName = `${fileName}.part`;

    beforeEach(() => {
        doneCallback = undefined as unknown as () => void;
        task = {
            begin: jest.fn().mockReturnThis(),
            progress: jest.fn().mockReturnThis(),
            done: jest.fn((cb: () => void) => { doneCallback = cb; return task; }),
            error: jest.fn((cb: typeof errorCallback) => { errorCallback = cb; return task; }),
            start: jest.fn(),
            stop: jest.fn(),
        };
        (createDownloadTask as jest.Mock).mockReturnValue(task);
        (RNFS.mkdir as jest.Mock).mockResolvedValue(undefined);
        (RNFS.exists as jest.Mock).mockResolvedValue(false);
        (RNFS.unlink as jest.Mock).mockResolvedValue(undefined);
        (RNFS.moveFile as jest.Mock).mockResolvedValue(undefined);
        (RNFS.stat as jest.Mock).mockResolvedValue({ size: 0 });
        // Default: the size check is inconclusive, so a download starts as before.
        global.fetch = jest.fn().mockResolvedValue(headResponse(false));
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    // Starts a session and triggers the library's 'done' callback, then flushes
    // the microtask queue so the (fire-and-forget, from the library's point of
    // view) async finalizeDownload() chain (exists -> [unlink] -> moveFile ->
    // emit) has fully settled before assertions run.
    const startAndTriggerDone = async () => {
        const session = new MobileDownloadSession(url, fileName);
        // Node's EventEmitter throws on an unhandled 'error' event - attach a
        // no-op listener so tests can assert on emitSpy without that throw.
        session.on('error', () => { /* asserted via emitSpy */ });
        const emitSpy = jest.spyOn(session, 'emit');

        session.start();
        await flushPromises();

        expect(doneCallback).toBeDefined();
        doneCallback();
        await flushPromises();

        return { session, emitSpy };
    };

    test('downloads to a temp destination, not the final fileName directly', async () => {
        const session = new MobileDownloadSession(url, fileName);
        session.start();
        await flushPromises();

        expect(createDownloadTask).toHaveBeenCalledWith(expect.objectContaining({
            destination: tempFileName,
        }));
        expect(createDownloadTask).not.toHaveBeenCalledWith(expect.objectContaining({
            destination: fileName,
        }));
    });

    test('moves the temp file to the final destination and emits a well-formed video:// URL on completion', async () => {
        const { emitSpy } = await startAndTriggerDone();

        expect(RNFS.moveFile).toHaveBeenCalledWith(tempFileName, fileName);
        expect(emitSpy).toHaveBeenCalledWith('done', 'video:///storage/emulated/0/Android/data/com.incyclist.app/files/videos/FR_Galibier_Demo.mp4');
    });

    test('unlinks a pre-existing file at the final destination before moving (idempotent re-download)', async () => {
        (RNFS.exists as jest.Mock).mockResolvedValue(true);

        await startAndTriggerDone();

        expect(RNFS.exists).toHaveBeenCalledWith(fileName);
        expect(RNFS.unlink).toHaveBeenCalledWith(fileName);

        const unlinkOrder = (RNFS.unlink as jest.Mock).mock.invocationCallOrder[0];
        const moveOrder = (RNFS.moveFile as jest.Mock).mock.invocationCallOrder[0];
        expect(unlinkOrder).toBeLessThan(moveOrder);
    });

    test('does not unlink when no file exists yet at the final destination', async () => {
        (RNFS.exists as jest.Mock).mockResolvedValue(false);

        await startAndTriggerDone();

        expect(RNFS.unlink).not.toHaveBeenCalled();
        expect(RNFS.moveFile).toHaveBeenCalledWith(tempFileName, fileName);
    });

    test('emits an error instead of done when the move fails', async () => {
        const moveError = new Error('ENOENT: temp file missing');
        (RNFS.moveFile as jest.Mock).mockRejectedValue(moveError);

        const { emitSpy } = await startAndTriggerDone();

        expect(emitSpy).toHaveBeenCalledWith('error', moveError);
        expect(emitSpy).not.toHaveBeenCalledWith('done', expect.anything());
    });

    describe('temp file left over from an earlier session', () => {
        const VIDEO_BYTES = 2508217062;

        // Only the temp file exists; the final destination does not.
        const givenTempFile = (size: number) => {
            (RNFS.exists as jest.Mock).mockImplementation(async (p: string) => p === tempFileName);
            (RNFS.stat as jest.Mock).mockResolvedValue({ size });
        };

        const start = async () => {
            const session = new MobileDownloadSession(url, fileName);
            session.on('error', () => { /* asserted via emitSpy */ });
            const emitSpy = jest.spyOn(session, 'emit');
            session.start();
            await flushPromises();
            await flushPromises();
            return emitSpy;
        };

        afterEach(() => {
            setPlatform('android', 36);
            jest.useRealTimers();
        });

        test('a complete temp file is moved into place without downloading again', async () => {
            givenTempFile(VIDEO_BYTES);
            (global.fetch as jest.Mock).mockResolvedValue(headResponse(true, VIDEO_BYTES));

            const emitSpy = await start();

            expect(global.fetch).toHaveBeenCalledWith(url, expect.objectContaining({ method: 'HEAD' }));
            expect(createDownloadTask).not.toHaveBeenCalled();
            expect(RNFS.moveFile).toHaveBeenCalledWith(tempFileName, fileName);
            expect(emitSpy).toHaveBeenCalledWith('done', 'video:///storage/emulated/0/Android/data/com.incyclist.app/files/videos/FR_Galibier_Demo.mp4');
        });

        test('an incomplete temp file is downloaded again', async () => {
            givenTempFile(Math.floor(VIDEO_BYTES * 0.82));
            (global.fetch as jest.Mock).mockResolvedValue(headResponse(true, VIDEO_BYTES));

            await start();

            expect(createDownloadTask).toHaveBeenCalledWith(expect.objectContaining({ destination: tempFileName }));
            expect(RNFS.moveFile).not.toHaveBeenCalled();
        });

        test('if the size check fails, it downloads as before', async () => {
            givenTempFile(VIDEO_BYTES);
            (global.fetch as jest.Mock).mockRejectedValue(new Error('Network request failed'));

            await start();

            expect(createDownloadTask).toHaveBeenCalled();
            expect(RNFS.moveFile).not.toHaveBeenCalled();
        });

        test('without a temp file, no size check is made', async () => {
            await start();

            expect(global.fetch).not.toHaveBeenCalled();
            expect(createDownloadTask).toHaveBeenCalled();
        });

        // Below Android 16 the DownloadManager reserves the file's full size before the first
        // byte, so a full-size temp file can still be a partial download.
        test('below Android 16, a full-size temp file is downloaded again', async () => {
            setPlatform('android', 35);
            givenTempFile(VIDEO_BYTES);
            (global.fetch as jest.Mock).mockResolvedValue(headResponse(true, VIDEO_BYTES));

            await start();

            expect(global.fetch).not.toHaveBeenCalled();
            expect(RNFS.moveFile).not.toHaveBeenCalled();
            expect(createDownloadTask).toHaveBeenCalledWith(expect.objectContaining({ destination: tempFileName }));
        });

        test('on iOS, a complete temp file is moved into place', async () => {
            setPlatform('ios', 17);
            givenTempFile(VIDEO_BYTES);
            (global.fetch as jest.Mock).mockResolvedValue(headResponse(true, VIDEO_BYTES));

            await start();

            expect(createDownloadTask).not.toHaveBeenCalled();
            expect(RNFS.moveFile).toHaveBeenCalledWith(tempFileName, fileName);
        });

        test('if the server does not answer the size check within 10s, it downloads as before', async () => {
            jest.useFakeTimers();
            givenTempFile(VIDEO_BYTES);
            (global.fetch as jest.Mock).mockImplementation((_url: string, init: { signal: AbortSignal }) =>
                new Promise((_resolve, reject) => {
                    init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
                })
            );

            const session = new MobileDownloadSession(url, fileName);
            session.start();
            await jest.advanceTimersByTimeAsync(9999);
            expect(createDownloadTask).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(1);
            expect(createDownloadTask).toHaveBeenCalled();
            expect(RNFS.moveFile).not.toHaveBeenCalled();
        });

        test('stopping while the size check runs neither finalizes nor starts a download', async () => {
            givenTempFile(VIDEO_BYTES);
            let answer: (value: unknown) => void = () => {};
            (global.fetch as jest.Mock).mockReturnValue(new Promise(resolve => { answer = resolve; }));

            const session = new MobileDownloadSession(url, fileName);
            session.start();
            await flushPromises();
            session.stop();
            answer(headResponse(true, VIDEO_BYTES));
            await flushPromises();
            await flushPromises();

            expect(RNFS.moveFile).not.toHaveBeenCalled();
            expect(createDownloadTask).not.toHaveBeenCalled();
        });
    });

    test('an out-of-space failure of the transfer is reported with a message that names it', async () => {
        const session = new MobileDownloadSession(url, fileName);
        const onError = jest.fn();
        session.on('error', onError);
        session.start();
        await flushPromises();

        errorCallback({ error: 'Download failed', errorCode: 1006 });

        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0][0].message).toMatch(/no space/i);
    });

    test('stop removes the partial file', async () => {
        const session = new MobileDownloadSession(url, fileName);
        session.start();
        await flushPromises();

        session.stop();

        expect(task.stop).toHaveBeenCalled();
        expect(RNFS.unlink).toHaveBeenCalledWith(tempFileName);
    });
});

describe('toDownloadError', () => {
    test('keeps other failures unchanged', () => {
        expect(toDownloadError('connection reset', 1004).message).toBe('connection reset');
        const err = new Error('ENOSPC: no space left on device');
        expect(toDownloadError(err)).toBe(err);
    });

    test('does not repeat an out-of-space text that is already there', () => {
        expect(toDownloadError('ENOSPC', 1006).message).toBe('ENOSPC');
    });
});

describe('MobileDownloadManager: downloads of an earlier app run', () => {
    const url = 'https://cdn.example.com/routes/ES_Demo.mp4';
    const videoDir = '/data/user/0/com.incyclist.app/files/videos';
    const fileName = `${videoDir}/ES_Demo.mp4`;
    const tempFileName = `${fileName}.part`;

    let callbacks: Record<string, (arg?: unknown) => void>;
    let existingFiles: string[];

    const createTask = (state: string, id = 'ES_Demo') => {
        const task: Record<string, unknown> = { id, state, start: jest.fn(), stop: jest.fn().mockResolvedValue(undefined) };
        ['begin', 'progress', 'done', 'error'].forEach((event) => {
            task[event] = jest.fn((cb) => { callbacks[event] = cb; return task; });
        });
        return task;
    };

    const restore = async (...tasks: unknown[]) => {
        (getExistingDownloadTasks as jest.Mock).mockResolvedValue(tasks);
        const manager = new MobileDownloadManager();
        await manager.restoreDownloads();
        return manager;
    };

    const startSession = async (session: IDownloadSession | undefined) => {
        const events = { started: jest.fn(), progress: jest.fn(), done: jest.fn(), error: jest.fn() };
        Object.entries(events).forEach(([event, listener]) => session?.on(event, listener));
        session?.start();
        await flushPromises();
        return events;
    };

    beforeEach(() => {
        jest.clearAllMocks();
        setPlatform('ios', 26);
        callbacks = {};
        existingFiles = [];
        global.fetch = jest.fn();
        (createDownloadTask as jest.Mock).mockImplementation(() => createTask('PENDING'));
        (RNFS.mkdir as jest.Mock).mockResolvedValue(undefined);
        (RNFS.exists as jest.Mock).mockImplementation(async (p: string) => existingFiles.includes(p));
        (RNFS.unlink as jest.Mock).mockImplementation(async (p: string) => { existingFiles = existingFiles.filter((f) => f !== p); });
        (RNFS.moveFile as jest.Mock).mockImplementation(async (from: string, to: string) => {
            if (!existingFiles.includes(from)) throw new Error('ENOENT');
            existingFiles = [...existingFiles.filter((p) => p !== from), to];
        });
    });

    afterEach(() => {
        setPlatform('android', 36);
        jest.useRealTimers();
    });

    test('a session has the id of its download task', async () => {
        const session = new MobileDownloadManager().createSession(url, fileName);
        await startSession(session);

        expect(session.id).toBe('ES_Demo');
        expect(createDownloadTask).toHaveBeenCalledWith(expect.objectContaining({ id: session.id }));
    });

    describe('restoreDownloads', () => {
        test('leaves files alone that nobody asked about', async () => {
            existingFiles = [tempFileName];
            await restore();

            expect(RNFS.moveFile).not.toHaveBeenCalled();
            expect(RNFS.unlink).not.toHaveBeenCalled();
            expect(existingFiles).toEqual([tempFileName]);
        });

        test('asks the library only once', async () => {
            const manager = await restore(createTask('DOWNLOADING'));
            await manager.restoreDownloads();
            expect(getExistingDownloadTasks).toHaveBeenCalledTimes(1);
        });

        test('does not reject when the library fails', async () => {
            (getExistingDownloadTasks as jest.Mock).mockRejectedValue(new Error('session is nil'));
            const manager = new MobileDownloadManager();

            await expect(manager.restoreDownloads()).resolves.toBeUndefined();
            expect(manager.restoreSession('ES_Demo', fileName)).toBeUndefined();
            await expect(manager.getPartState(fileName, url)).resolves.toBe('missing');
        });

        test('does not keep the app launch waiting, but still uses a late answer', async () => {
            jest.useFakeTimers({ doNotFake: ['setImmediate'] });
            let answer: (tasks: unknown[]) => void = () => {};
            (getExistingDownloadTasks as jest.Mock).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
            const manager = new MobileDownloadManager();
            const onRestored = jest.fn();

            const restored = manager.restoreDownloads().then(onRestored);
            await jest.advanceTimersByTimeAsync(2999);
            expect(onRestored).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            await restored;

            expect(manager.restoreSession('ES_Demo', fileName)).toBeUndefined();
            const partState = manager.getPartState(fileName, url);
            answer([createTask('DOWNLOADING')]);
            await expect(partState).resolves.toBe('partial');

            const events = await startSession(manager.createSession(url, fileName));
            expect(events.started).toHaveBeenCalledTimes(1);
            expect(createDownloadTask).not.toHaveBeenCalled();
        });
    });

    describe('restoreSession', () => {
        test('continues a running download', async () => {
            const task = createTask('DOWNLOADING');
            const manager = await restore(task);

            const session = manager.restoreSession('ES_Demo', fileName);
            expect(session?.id).toBe('ES_Demo');
            const events = await startSession(session);
            expect(events.started).toHaveBeenCalledTimes(1);
            expect(task.start).not.toHaveBeenCalled();
            expect(createDownloadTask).not.toHaveBeenCalled();

            callbacks.progress({ bytesDownloaded: 50, bytesTotal: 100 });
            expect(events.progress).toHaveBeenCalledWith('50.0', expect.anything(), 50);
            expect(events.done).not.toHaveBeenCalled();

            existingFiles.push(tempFileName);
            callbacks.done();
            await flushPromises();
            expect(existingFiles).toEqual([fileName]);
            expect(events.done).toHaveBeenCalledTimes(1);
            expect(events.done).toHaveBeenCalledWith(`video://${fileName}`);
        });

        test('finalizes a task once that finished between being restored and being claimed', async () => {
            const task = createTask('DOWNLOADING');
            const manager = await restore(task);
            task.state = 'DONE';
            existingFiles.push(tempFileName);

            const events = await startSession(manager.restoreSession('ES_Demo', fileName));
            callbacks.done();
            await flushPromises();

            expect(events.done).toHaveBeenCalledTimes(1);
            expect(RNFS.moveFile).toHaveBeenCalledTimes(1);
            expect(existingFiles).toEqual([fileName]);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        test('reports a failure between being claimed and being started', async () => {
            const task = createTask('DOWNLOADING');
            const session = (await restore(task)).restoreSession('ES_Demo', fileName);
            task.state = 'FAILED';

            const events = await startSession(session);

            expect(events.error).toHaveBeenCalledTimes(1);
            expect(createDownloadTask).not.toHaveBeenCalled();
        });

        test('returns undefined when there is no live task', async () => {
            const failing = createTask('DOWNLOADING', 'Failed');
            const manager = await restore(createTask('DOWNLOADING'), failing);
            failing.state = 'FAILED';

            expect(manager.restoreSession('Unknown', `${videoDir}/Unknown.mp4`)).toBeUndefined();
            expect(manager.restoreSession('Failed', `${videoDir}/Failed.mp4`)).toBeUndefined();
            expect(manager.restoreSession('ES_Demo', fileName)).toBeDefined();
            expect(manager.restoreSession('ES_Demo', fileName)).toBeUndefined();
        });

        test('a stopped session stops its task', async () => {
            const task = createTask('DOWNLOADING');
            const session = (await restore(task)).restoreSession('ES_Demo', fileName);
            await startSession(session);

            session?.stop();

            expect(task.stop).toHaveBeenCalled();
        });

        test('a download that iOS cancelled is discarded and downloaded again', async () => {
            const task = createTask('PAUSED');
            const manager = await restore(task);

            expect(task.stop).toHaveBeenCalled();
            // the second call makes the library cancel the replacement task it has created
            expect(getExistingDownloadTasks).toHaveBeenCalledTimes(2);
            const stopOrder = (task.stop as jest.Mock).mock.invocationCallOrder[0];
            expect((getExistingDownloadTasks as jest.Mock).mock.invocationCallOrder[1]).toBeGreaterThan(stopOrder);
            expect(manager.restoreSession('ES_Demo', fileName)).toBeUndefined();
            await expect(manager.getPartState(fileName, url)).resolves.toBe('missing');

            await startSession(manager.createSession(url, fileName));
            expect(createDownloadTask).toHaveBeenCalledTimes(1);
        });
    });

    test('a running download is still continued next to one that iOS cancelled', async () => {
        const running = createTask('DOWNLOADING', 'Running');
        (getExistingDownloadTasks as jest.Mock)
            .mockResolvedValueOnce([createTask('PAUSED'), createTask('DOWNLOADING', 'Running')])
            .mockResolvedValueOnce([running]);
        const manager = new MobileDownloadManager();
        await manager.restoreDownloads();

        await startSession(manager.restoreSession('Running', `${videoDir}/Running.mp4`));

        // the library only reports to the tasks it returned last
        expect(running.done).toHaveBeenCalled();
    });

    describe('getPartState', () => {
        test('a delivered file is complete, and is moved into place without any request', async () => {
            const manager = await restore();
            existingFiles = [tempFileName];

            await expect(manager.getPartState(fileName, url)).resolves.toBe('complete');
            expect(existingFiles).toEqual([tempFileName]);

            const events = await startSession(manager.createSession(url, fileName));
            expect(events.done).toHaveBeenCalledWith(`video://${fileName}`);
            expect(existingFiles).toEqual([fileName]);
            expect(global.fetch).not.toHaveBeenCalled();
            expect(createDownloadTask).not.toHaveBeenCalled();
        });

        test('a file whose task finished after being restored is complete', async () => {
            const task = createTask('DOWNLOADING');
            const manager = await restore(task);
            task.state = 'DONE';
            existingFiles = [tempFileName];

            await expect(manager.getPartState(fileName, url)).resolves.toBe('complete');
            const events = await startSession(manager.createSession(url, fileName));
            expect(events.done).toHaveBeenCalledTimes(1);
        });

        test('the file of a running task is partial, even next to a file of an older download', async () => {
            const manager = await restore(createTask('DOWNLOADING'));
            await expect(manager.getPartState(fileName, url)).resolves.toBe('partial');

            existingFiles = [tempFileName];
            await expect(manager.getPartState(fileName, url)).resolves.toBe('partial');
        });

        test('without a file and a task, the download is missing and starts again', async () => {
            const task = createTask('DOWNLOADING');
            const manager = await restore(task);
            task.state = 'DONE';

            await expect(manager.getPartState(fileName, url)).resolves.toBe('missing');
            await startSession(manager.createSession(url, fileName));
            expect(createDownloadTask).toHaveBeenCalledTimes(1);
        });
    });

    describe('deletePart', () => {
        test('stops the running task and removes the file', async () => {
            const task = createTask('DOWNLOADING');
            const manager = await restore(task);
            existingFiles = [tempFileName, fileName];

            await manager.deletePart(fileName);

            expect(task.stop).toHaveBeenCalled();
            expect(existingFiles).toEqual([fileName]);

            await startSession(manager.createSession('https://new.example.com/ES_Demo.mp4', fileName));
            expect(createDownloadTask).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://new.example.com/ES_Demo.mp4' }));
        });

        test('does nothing when there is nothing to delete', async () => {
            await expect((await restore()).deletePart(fileName)).resolves.toBeUndefined();
            expect(RNFS.unlink).not.toHaveBeenCalled();
        });
    });

    test('Android behaves as without these members', async () => {
        setPlatform('android', 36);
        existingFiles = [tempFileName];
        const manager = new MobileDownloadManager();
        await manager.restoreDownloads();

        expect(getExistingDownloadTasks).not.toHaveBeenCalled();
        expect(manager.supportsResume()).toBe(false);
        expect(manager.restoreSession('ES_Demo', fileName)).toBeUndefined();
        await expect(manager.getPartState(fileName, url)).resolves.toBe('unknown');

        await manager.deletePart(fileName);
        expect(existingFiles).toEqual([]);
    });

    test('iOS supports resuming a download', () => {
        expect(new MobileDownloadManager().supportsResume()).toBe(true);
    });
});

describe('MobileDownloadManager.hasPartFile', () => {
    test('a download is always written to a part file', () => {
        expect(new MobileDownloadManager().hasPartFile()).toBe(true);
    });
});

describe('MobileDownloadManager.getFreeSpace', () => {
    test('returns the free bytes of the app storage', async () => {
        (RNFS.getFSInfo as jest.Mock).mockResolvedValue({ freeSpace: 5_000_000_000, totalSpace: 64_000_000_000 });
        await expect(new MobileDownloadManager().getFreeSpace()).resolves.toBe(5_000_000_000);
    });

    test('returns undefined when the storage can not be read', async () => {
        (RNFS.getFSInfo as jest.Mock).mockRejectedValue(new Error('denied'));
        await expect(new MobileDownloadManager().getFreeSpace('/x')).resolves.toBeUndefined();
    });
});

describe('toLogSafeUrl', () => {
    it('drops query, fragment and userinfo from public URLs', () => {
        expect(toLogSafeUrl('https://user:pw@cdn.example.com/a/b.mp4?x=1#f')).toBe('https://cdn.example.com/a/b.mp4');
    });
    it('omits host, token and handle for private hosts', () => {
        expect(toLogSafeUrl('http://192.168.1.20:8080/v/abc123?t=SECRET')).toBe('/v/<redacted>');
        expect(toLogSafeUrl('http://10.0.0.5/v/abc?t=S')).toBe('/v/<redacted>');
        expect(toLogSafeUrl('http://172.20.1.1:1/v/abc')).toBe('/v/<redacted>');
        expect(toLogSafeUrl('http://localhost:1/v/abc')).toBe('/v/<redacted>');
        expect(toLogSafeUrl('http://[::1]:1/v/abc')).toBe('/v/<redacted>');
        expect(toLogSafeUrl('http://my-pc.local/v/abc')).toBe('/v/<redacted>');
    });
    it('handles empty and non-URL input', () => {
        expect(toLogSafeUrl(undefined)).toBe('');
        expect(toLogSafeUrl('foo?t=SECRET')).toBe('foo');
    });
});

describe('scrubLogText / toDownloadError', () => {
    it('scrubs URLs and token values from text', () => {
        const out = scrubLogText('failed http://192.168.1.20:8080/v/abc?t=SECRET and t=OTHER');
        expect(out).not.toMatch(/SECRET|OTHER|192\.168/);
    });
    it('keeps no-space wording and scrubs the message', () => {
        const e = toDownloadError('ENOSPC http://10.0.0.5/v/h?t=SECRET');
        expect(e.message).toMatch(/ENOSPC/);
        expect(e.message).not.toMatch(/SECRET|10\.0\.0\.5/);
        const e2 = toDownloadError('write http://10.0.0.5/v/h?t=SECRET', 1006);
        expect(e2.message).toMatch(/^no space left on device/);
        expect(e2.message).not.toMatch(/SECRET/);
    });
});

describe('MobileDownloadSession logging', () => {
    it('never logs the token or the LAN address of a local-link URL', async () => {
        const { EventLogger } = require('gd-eventlog');
        const spy = jest.spyOn(EventLogger.prototype, 'logEvent').mockImplementation(() => undefined);
        let errCb: any;
        const task: any = { begin: jest.fn().mockReturnThis(), progress: jest.fn().mockReturnThis(), done: jest.fn().mockReturnThis(),
            error: jest.fn((cb) => { errCb = cb; return task; }), start: jest.fn(), stop: jest.fn() };
        (createDownloadTask as jest.Mock).mockReturnValue(task);
        (RNFS.mkdir as jest.Mock).mockResolvedValue(undefined);

        const session = new MobileDownloadSession('http://192.168.1.20:8080/v/handle1?t=SECRET', '/v/x.mp4');
        session.on('error', () => undefined);
        session.start();
        await new Promise(process.nextTick);
        errCb({ error: 'fail http://192.168.1.20:8080/v/handle1?t=SECRET', errorCode: 1 });
        session.stop();

        const logged = JSON.stringify(spy.mock.calls);
        expect(logged).not.toMatch(/SECRET|192\.168|handle1/);
        spy.mockRestore();
    });
});
