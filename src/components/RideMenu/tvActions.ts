import type { AnyRidePageDisplayProps, IRidePageService } from 'incyclist-services';
import type { RideMenuAction } from './types';

type OverlayDisplayProps = Pick<AnyRidePageDisplayProps, 'cornerWidget' | 'prevRides' | 'menuProps'>;

/**
 * What is a button of its own on the ride screen, as entries of the Ride Menu: while riding, the
 * keys of a TV remote adjust the ride (useRideSwipeProtection), so they can't reach those buttons.
 * Each entry is there for as long as the ride screen has the button.
 */
export const getTvActions = (displayProps: OverlayDisplayProps | null | undefined, service: IRidePageService): RideMenuAction[] => {
    const { cornerWidget, prevRides, menuProps } = displayProps ?? {};
    const actions: RideMenuAction[] = [];

    if (cornerWidget) {
        actions.push({
            label: cornerWidget === 'workout' ? 'Show Elevation' : 'Show Steps',
            onPress: () => service.onToggleCornerWidget(),
        });
    }
    if (prevRides && prevRides.mode !== 'hidden') {
        const collapsed = prevRides.mode === 'condensed';
        actions.push({
            label: collapsed ? 'Show Previous Rides' : 'Hide Previous Rides',
            onPress: () => (collapsed ? service.onExpandPrevRides?.() : service.onCollapsePrevRides?.()),
        });
    }
    // A workout-only ride (no route, so no Ride Settings) ends with its workout: that is End Ride
    if (menuProps?.canStepBack !== undefined && menuProps.showRideSettings) {
        actions.push({ label: 'Stop Workout', onPress: () => service.onStopWorkout(), final: true });
    }
    return actions;
};
