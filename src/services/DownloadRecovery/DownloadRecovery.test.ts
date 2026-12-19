import type { recoverDownloads as RecoverDownloads } from './DownloadRecovery';

const mockRouteList = {
    isStillLoading: jest.fn(),
    preload: jest.fn(),
    getVisibleRoutes: jest.fn(),
    getRouteDetails: jest.fn(),
    getCard: jest.fn(),
};

jest.mock('incyclist-services', () => ({ getRouteList: () => mockRouteList }));
jest.mock('../../bindings/download', () => ({
    getDownloadId: (file: string) => file.split('/').pop()?.replace(/\.[^.]*$/, ''),
}));

const url = 'https://cdn.example.com/routes/ES_Demo.mp4';

const createRoute = (description: Record<string, unknown>) => ({ description: { id: 'r1', hasVideo: true, videoUrl: url, ...description } });

describe('recoverDownloads', () => {
    let recoverDownloads: typeof RecoverDownloads;
    const card = { getRouteData: jest.fn(), download: jest.fn() };
    const manager = { restoreDownloads: jest.fn() };

    beforeEach(() => {
        jest.resetAllMocks();
        mockRouteList.isStillLoading.mockReturnValue(false);
        mockRouteList.getVisibleRoutes.mockReturnValue([createRoute({})]);
        mockRouteList.getCard.mockReturnValue(card);
        card.getRouteData.mockReturnValue({ video: {} });
        manager.restoreDownloads.mockResolvedValue(['ES_Demo']);

        // the module recovers the downloads only once
        jest.isolateModules(() => { recoverDownloads = require('./DownloadRecovery').recoverDownloads; });
    });

    test('continues the download of the route the video belongs to', async () => {
        mockRouteList.getVisibleRoutes.mockReturnValue([
            createRoute({ id: 'r0', videoUrl: 'https://cdn.example.com/routes/Other.mp4' }),
            createRoute({}),
        ]);

        await recoverDownloads(manager);

        expect(mockRouteList.getRouteDetails).toHaveBeenCalledWith('r1');
        expect(mockRouteList.getCard).toHaveBeenCalledWith('r1');
        expect(card.download).toHaveBeenCalledTimes(1);
    });

    test('prefers the download URL of the route over its video URL', async () => {
        mockRouteList.getVisibleRoutes.mockReturnValue([createRoute({ downloadUrl: url, videoUrl: 'https://cdn.example.com/stream/x.m3u8' })]);

        await recoverDownloads(manager);

        expect(card.download).toHaveBeenCalledTimes(1);
    });

    test('waits until the routes are loaded', async () => {
        let loaded: () => void = () => {};
        mockRouteList.isStillLoading.mockReturnValue(true);
        mockRouteList.preload.mockReturnValue({ wait: () => new Promise<void>((resolve) => { loaded = resolve; }) });

        const recovery = recoverDownloads(manager);
        await new Promise((resolve) => setImmediate(resolve));
        expect(manager.restoreDownloads).toHaveBeenCalled();
        expect(card.download).not.toHaveBeenCalled();

        loaded();
        await recovery;
        expect(card.download).toHaveBeenCalledTimes(1);
    });

    test.each([
        ['is already downloaded', { isDownloaded: true }],
        ['is a local route', { isLocal: true }],
        ['has no video', { hasVideo: false }],
        ['has another video', { videoUrl: 'https://cdn.example.com/routes/Other.mp4' }],
    ])('does not download a route that %s', async (_name, description) => {
        mockRouteList.getVisibleRoutes.mockReturnValue([createRoute(description)]);

        await recoverDownloads(manager);

        expect(card.download).not.toHaveBeenCalled();
    });

    test('keeps the download for later when the route details can not be loaded', async () => {
        card.getRouteData.mockReturnValue(undefined);

        await recoverDownloads(manager);

        expect(card.download).not.toHaveBeenCalled();
    });

    test('a failure of one download does not affect the next one', async () => {
        manager.restoreDownloads.mockResolvedValue(['ES_Demo', 'ES_Demo']);
        mockRouteList.getRouteDetails.mockRejectedValueOnce(new Error('boom'));

        await recoverDownloads(manager);

        expect(card.download).toHaveBeenCalledTimes(1);
    });

    test('runs only once', async () => {
        await recoverDownloads(manager);
        await recoverDownloads(manager);

        expect(manager.restoreDownloads).toHaveBeenCalledTimes(1);
    });

    test('never throws', async () => {
        manager.restoreDownloads.mockRejectedValue(new Error('boom'));
        await expect(recoverDownloads(manager)).resolves.toBeUndefined();
        await expect(recoverDownloads(undefined)).resolves.toBeUndefined();
    });
});
