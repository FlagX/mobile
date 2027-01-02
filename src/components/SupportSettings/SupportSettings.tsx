import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Share, Linking } from 'react-native';
import {
    useSupportSettingsDisplay,
    SupportSettingsDisplayProps,
    SupportLinkClickId,
    DonationClickId,
} from 'incyclist-services';
import { useLogging, useUnmountEffect } from '../../hooks';
import { QrCodeDialog, QrCodeLink } from '../QrCode';
import { SupportSettingsView } from './SupportSettingsView';

const getQrCodeLink = (props: SupportSettingsDisplayProps, url: string, id: SupportLinkClickId): QrCodeLink => {
    const { appInfo } = props;
    if (id === 'privacy') {
        return { title: appInfo.labels.privacy, url, addressText: appInfo.privacyAddress };
    }
    const link = props.helpLinks.find(l => l.id === id);
    return { title: link?.shortLabel ?? '', url, addressText: link?.addressText };
};

interface SupportSettingsProps {
    onClose: () => void;
}

const errorMessage = (err: unknown): string => {
    if (err instanceof Error) return err.message;
    return typeof err === 'string' ? err : 'unknown error';
};

export const SupportSettings = ({ onClose }: SupportSettingsProps) => {
    const [displayProps, setDisplayProps] = useState<SupportSettingsDisplayProps | null>(null);
    const [qrCodeLink, setQrCodeLink] = useState<QrCodeLink | null>(null);
    const refInitialized = useRef(false);
    const service = useSupportSettingsDisplay();
    const { logEvent } = useLogging('SupportSettingsPage');

    useEffect(() => {
        if (refInitialized.current) return;
        service.open();
        setDisplayProps(service.getDisplayProps());
        refInitialized.current = true;
    }, [service]);

    useUnmountEffect(() => {
        service.close();
    });

    const emailDetails = displayProps?.helpLinks.find(l => l.id === 'email')?.email;

    const handleClose = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'back', eventSource: 'user' });
        onClose();
    }, [onClose, logEvent]);

    const onShareUuid = useCallback(async () => {
        if (!displayProps) return;
        logEvent({ message: 'button clicked', button: 'share uuid', eventSource: 'user' });
        try {
            await Share.share({ message: displayProps.appInfo.uuid });
        } catch (err: unknown) {
            logEvent({ message: 'sharing cancelled or failed', reason: errorMessage(err) });
        }
    }, [displayProps, logEvent]);

    const shareDetails = useCallback(async (trigger: 'button' | 'fallback') => {
        if (!emailDetails) return;
        try {
            const result = await Share.share({ message: emailDetails.copyText });
            // The service has no 'cancelled' result type, so a dismissed sheet is not reported as success
            if (result.action !== Share.dismissedAction) {
                service.onDetailsCopied(trigger, 'success');
            }
        } catch {
            service.onDetailsCopied(trigger, 'failed');
        }
    }, [emailDetails, service]);

    const onShareDetails = useCallback(() => {
        logEvent({ message: 'button clicked', button: 'share details', eventSource: 'user' });
        shareDetails('button');
    }, [shareDetails, logEvent]);

    // No canOpenURL gate: on Android 11+ it reports false for mailto: without a <queries> entry
    const openEmail = useCallback(async (url: string) => {
        try {
            await Linking.openURL(url);
            service.onEmailOpenResult('opened');
        } catch (err: unknown) {
            service.onEmailOpenResult('failed', errorMessage(err));
            await shareDetails('fallback');
        }
    }, [service, shareDetails]);

    const openUrl = useCallback(async (url: string) => {
        try {
            await Linking.openURL(url);
        } catch (err: unknown) {
            logEvent({ message: 'failed to open url', url, reason: errorMessage(err) });
        }
    }, [logEvent]);

    const onOpenUrl = useCallback((url: string, id: SupportLinkClickId) => {
        service.onLinkClicked(id);
        if (displayProps?.linksAsQrCode) {
            setQrCodeLink(getQrCodeLink(displayProps, url, id));
        } else if (id === 'email') {
            openEmail(url);
        } else {
            openUrl(url);
        }
    }, [service, displayProps, openEmail, openUrl]);

    const closeQrCode = useCallback(() => setQrCodeLink(null), []);

    const onDonate = useCallback((id: DonationClickId, url: string) => {
        service.onDonationClicked(id);
        openUrl(url);
    }, [service, openUrl]);

    return (
        <>
            <SupportSettingsView
                displayProps={displayProps}
                onClose={handleClose}
                onShareUuid={onShareUuid}
                onOpenUrl={onOpenUrl}
                onDonate={onDonate}
                onShareDetails={onShareDetails}
            />
            {qrCodeLink && <QrCodeDialog {...qrCodeLink} onClose={closeQrCode} />}
        </>
    );
};
