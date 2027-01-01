import React, { useState, useCallback, useEffect } from 'react';
import { Linking } from 'react-native';
import { useActivityRide, DonationChannelId } from 'incyclist-services';
import Share from 'react-native-share';
import { ActivitySaveObserver, ActivitySaveProps, ActivitySummaryDialogProps, ActivitySummaryDialogViewProps } from './types';
import { ActivitySummaryDialogView } from './ActivitySummaryDialogView';
import { useLogging } from '../../hooks';
import { ErrorBoundary } from '../ErrorBoundary';
import { createMMKV } from 'react-native-mmkv';
import RNFS from 'react-native-fs';
import { deleteIfExisting } from '../../utils/file';

export const ActivitySummaryDialog = ({ onClose, onExit, videoRemoval, onVideoKeepInstead }: ActivitySummaryDialogProps) => {
    const service = useActivityRide();
    const { logError, logEvent } = useLogging('ActivitySummaryDialog');

    const [displayProps, setDisplayProps] = useState(() => 
        service.getActivitySummaryDisplayProperties()
    );

    // isSaving, isSaved and saveError are not in the types of the currently installed incyclist-services yet
    const { isSaving = false, isSaved = false, saveError } = (displayProps ?? {}) as ActivitySaveProps;
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const refresh = useCallback(() => {
        setDisplayProps(service.getActivitySummaryDisplayProperties());
    }, [service]);

    const followSave = useCallback((observer: ActivitySaveObserver) => {
        observer.on('done', refresh);
        observer.on('save.done', refresh);
        refresh();
    }, [refresh]);

    // opened again while the ride is being saved
    useEffect(() => {
        const { getSaveObserver } = service as { getSaveObserver?: () => ActivitySaveObserver | undefined };
        const runningSave = getSaveObserver?.call(service);
        if (runningSave) followSave(runningSave);
    }, [service, followSave]);

    const handleSave = useCallback(() => {
        logEvent({ message: 'save clicked' });
        followSave(service.save());
    }, [service, logEvent, followSave]);

    const handleClose = useCallback(() => {
        if (isSaved) {
            onExit();
        } else {
            onClose();
        }
    }, [isSaved, onExit, onClose]);

    const handleDelete = useCallback(() => {
        setShowDeleteConfirm(true);
    }, []);

    const handleDeleteConfirm = useCallback(async () => {
        logEvent({ message: 'delete confirmed' });
        setShowDeleteConfirm(false);
        try {
            await service.delete();
            onExit();
        } catch (err: any) {
            logError(err as Error, 'handleDeleteConfirm');
        }
    }, [service, onExit, logEvent, logError]);

    const handleDeleteCancel = useCallback(() => {
        setShowDeleteConfirm(false);
    }, []);

    const donationLinks = displayProps?.donation?.links;

    const handleDonateClicked = useCallback(async (channelId: DonationChannelId) => {
        const link = donationLinks?.find(l => l.id === channelId);
        service.onDonateClicked(channelId);
        if (!link) return;
        try {
            await Linking.openURL(link.url);
        } catch (err: unknown) {
            logError(err as Error, 'handleDonateClicked');
        }
    }, [service, donationLinks, logError]);

    const handleDonateHidden = useCallback(() => {
        service.onDonateHidden();
        refresh();
    }, [service, refresh]);

    const handleShareFile = useCallback(async (path: string) => {
        logEvent({ message: 'share file', path });
        try {
            let sharePath = path;

            if (path.startsWith('mmkv:/')) {
                // MMKV paths need to be materialized to a real file first
                const withoutScheme = path.slice('mmkv:/'.length);
                const slashIdx = withoutScheme.indexOf('/');
                const dbId = withoutScheme.substring(0, slashIdx);


                const key = withoutScheme.substring(slashIdx + 1).replace(/\.json$/, '');
                const storage = createMMKV({ id: dbId });

                const raw = storage.getString(key);
                if (!raw) throw new Error(`MMKV key not found: ${key} in ${dbId}`);
                const fileName = key.split('/').pop() ?? 'activity.json';
                sharePath = `${RNFS.CachesDirectoryPath}/${fileName}`;
                await deleteIfExisting(sharePath)
                await RNFS.writeFile(sharePath, raw, 'utf8');
            
            } else {
                // Filesystem files in private data dir need to be copied to cache for sharing on Android
                const fileName = path.split('/').pop() ?? 'activity.file';
                sharePath = `${RNFS.CachesDirectoryPath}/${fileName}`;
                await deleteIfExisting(sharePath)
                await RNFS.copyFile(path, sharePath);
            }            

            const url =  sharePath.startsWith('file://') ? sharePath : 'file://' + sharePath
            await Share.open({
                url,
                type: 'application/octet-stream',
                failOnCancel: false,
            });
        } catch (err:any) {
            logError(err as Error, 'handleShareFile');
        }
    }, [logEvent, logError]);


    if (!displayProps || !displayProps.activity) {
        return null;
    }

        // showWorkoutSummary/workoutGraph aren't in the currently installed incyclist-services
        // type yet (added in services PR #493, "Ride Summary shows a map for a route-less
        // workout ride" - pending npm release + a package.json bump here). Bridged loosely so
        // this screen is ready the moment that lands, without blocking on it. Once the
        // dependency is bumped, drop this cast and type displayProps normally.
        const extendedDisplayProps = displayProps as typeof displayProps & {
            showWorkoutSummary?: boolean
            workoutGraph?: ActivitySummaryDialogViewProps['workoutGraph']
        }

        return (
            <ErrorBoundary >
                <ActivitySummaryDialogView
                    activity={displayProps.activity}
                    showMap={displayProps.showMap ?? false}
                    showSave={displayProps.showSave ?? false}
                    showContinue = {displayProps.showContinue ?? true}
                    showWorkoutSummary={extendedDisplayProps.showWorkoutSummary ?? false}
                    workoutGraph={extendedDisplayProps.workoutGraph}
                    preview={displayProps.preview}
                    units={displayProps.units}
                    isSaving={isSaving}
                    isSaved={isSaved}
                    saveError={saveError}
                    showDeleteConfirm={showDeleteConfirm}
                    onSave={handleSave}
                    onClose={handleClose}
                    onDelete={handleDelete}
                    onDeleteConfirm={handleDeleteConfirm}
                    onDeleteCancel={handleDeleteCancel}
                    onShareFile={handleShareFile}
                    videoRemoval={videoRemoval}
                    onVideoKeepInstead={onVideoKeepInstead}
                    donation={displayProps.donation}
                    onDonateClicked={handleDonateClicked}
                    onDonateHidden={handleDonateHidden}
                />
            </ErrorBoundary>
        );
};