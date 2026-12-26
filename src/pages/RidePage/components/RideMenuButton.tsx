import React from 'react';
import { Platform } from 'react-native';
import { Button } from '../../../components';

interface RideMenuButtonProps {
    onPress: () => void;
}

/** Opens the Ride Menu. On a TV it can't be focused while riding: it names the key that opens the menu. */
export const RideMenuButton = React.memo(({ onPress }: RideMenuButtonProps) => (
    <Button id="menu" label={Platform.isTV ? 'Menu (OK)' : 'Menu'} primary={true} onClick={onPress} />
));
