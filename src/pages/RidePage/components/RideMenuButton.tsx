import React from 'react';
import { hasRemoteKeys } from '../../../bindings/remoteKeys';
import { Button } from '../../../components';

interface RideMenuButtonProps {
    onPress: () => void;
    /** the menu lies over the button, which must not take the remote's focus then */
    menuOpen: boolean;
}

/** Opens the Ride Menu. On a TV it can't be focused while riding: it names the key that opens the menu. */
export const RideMenuButton = React.memo(({ onPress, menuOpen }: RideMenuButtonProps) => (
    <Button
        id="menu"
        label={hasRemoteKeys() ? 'Menu (OK)' : 'Menu'}
        primary={true}
        onClick={onPress}
        focusable={hasRemoteKeys() && menuOpen ? false : undefined}
    />
));
