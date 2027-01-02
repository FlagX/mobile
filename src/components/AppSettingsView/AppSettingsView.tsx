import React, { useCallback, useContext, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, findNodeHandle } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import { colors } from '../../theme';
import { AppSettingsViewProps } from './types';
import { Button } from '../ButtonBar/ButtonBar';
import { OperationsSelector } from '../OperationsSelector';
import type { ChipRef } from '../ChipSelect';
import { Dialog } from '../Dialog';

/**
 * Context to allow parent components (like AppsDialog) to override the standalone behavior
 * of AppSettingsView without modifying intermediate smart components.
 */
export const AppSettingsContext = React.createContext({ standalone: true });

export interface ExtendedAppSettingsViewProps extends AppSettingsViewProps {
    standalone?: boolean;
}

export const AppSettingsView = ({
    title,
    isConnected,
    isConnecting,
    connectButton,
    operations,
    onDisconnect,
    onOperationsChanged,
    onBack,
    standalone: standaloneProp,
}: ExtendedAppSettingsViewProps) => {
    const { standalone: contextStandalone } = useContext(AppSettingsContext);
    const standalone = standaloneProp ?? contextStandalone;

    // With a TV remote, down from Disconnect went past the operations to the next app: their chips are
    // at the left, not below the button (nextFocusDown takes the view's tag).
    const [firstChipTag, setFirstChipTag] = useState<number | undefined>(undefined);
    const onFirstChipRef = useCallback<ChipRef>((chip) => {
        setFirstChipTag(chip ? findNodeHandle(chip) ?? undefined : undefined);
    }, []);

    const handleDisconnect = useCallback(() => {
        if (onDisconnect) {
            onDisconnect();
        }
    }, [onDisconnect]);

    const content = (
        <View style={styles.content}>
            <View style={styles.connectArea}>
                {!isConnected && !isConnecting && connectButton()}
                {isConnected && (
                    <Button 
                        label="Disconnect" 
                        nextFocusDown={isTV() ? firstChipTag : undefined}
                        onClick={handleDisconnect} 
                        attention 
                    />
                )}
            </View>

            {isConnecting && (
                <View style={styles.loaderArea}>
                    <ActivityIndicator size="large" color={colors.buttonPrimary} />
                </View>
            )}

            {isConnected && (
                <View style={styles.operationsArea}>
                    <OperationsSelector 
                        operations={operations || []} 
                        onChanged={onOperationsChanged} 
                        firstChipRef={onFirstChipRef}
                    />
                </View>
            )}
        </View>
    );

    if (!standalone) {
        return content;
    }

    return (
        <Dialog
            title={title}
            variant="details"
            onOutsideClick={onBack}
        >
            {content}
        </Dialog>
    );
};

const styles = StyleSheet.create({
    content: {
        flex: 1,
    },
    connectArea: {
        alignItems: 'center',
        marginVertical: 16,
    },
    loaderArea: {
        marginVertical: 16,
        alignItems: 'center',
    },
    operationsArea: {
        flex: 1,
        marginTop: 16,
    },
});