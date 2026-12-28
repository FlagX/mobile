import { getTvActions } from './tvActions';

const service: any = {
    onStopWorkout: jest.fn(),
    onToggleCornerWidget: jest.fn(),
    onExpandPrevRides: jest.fn(),
    onCollapsePrevRides: jest.fn(),
};
const workoutMenu = { canStepBack: false, canStepForward: true, showRideSettings: true };
const labels = (props: any) => getTvActions(props, service).map(a => a.label);
const press = (props: any) => getTvActions(props, service)[0].onPress();

describe('getTvActions', () => {
    beforeEach(() => jest.clearAllMocks());

    it('is empty without display props and in a plain route ride', () => {
        expect(labels(null)).toEqual([]);
        expect(labels({ menuProps: { showRideSettings: true }, prevRides: { mode: 'hidden', rows: [] } })).toEqual([]);
    });

    it('offers Stop Workout in a route ride with a workout, not in a workout-only ride', () => {
        expect(labels({ menuProps: workoutMenu })).toEqual(['Stop Workout']);
        expect(labels({ menuProps: { ...workoutMenu, showRideSettings: false } })).toEqual([]);

        press({ menuProps: workoutMenu });
        expect(service.onStopWorkout).toHaveBeenCalledTimes(1);
    });

    it('switches the corner widget, named after what it switches to', () => {
        expect(labels({ cornerWidget: 'workout' })).toEqual(['Show Elevation']);
        expect(labels({ cornerWidget: 'elevation' })).toEqual(['Show Steps']);

        press({ cornerWidget: 'workout' });
        expect(service.onToggleCornerWidget).toHaveBeenCalledTimes(1);
    });

    it('hides and shows the previous rides', () => {
        expect(labels({ prevRides: { mode: 'list' } })).toEqual(['Hide Previous Rides']);
        press({ prevRides: { mode: 'list' } });
        expect(service.onCollapsePrevRides).toHaveBeenCalledTimes(1);

        expect(labels({ prevRides: { mode: 'condensed' } })).toEqual(['Show Previous Rides']);
        press({ prevRides: { mode: 'condensed' } });
        expect(service.onExpandPrevRides).toHaveBeenCalledTimes(1);
    });

    it('puts Stop Workout last and marks it as final, as it cannot be undone', () => {
        const actions = getTvActions({ menuProps: workoutMenu, cornerWidget: 'workout', prevRides: { mode: 'list' } } as any, service);

        expect(actions.map(a => a.label)).toEqual(['Show Elevation', 'Hide Previous Rides', 'Stop Workout']);
        expect(actions.map(a => !!a.final)).toEqual([false, false, true]);
    });
});
