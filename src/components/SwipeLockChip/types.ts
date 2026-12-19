export interface SwipeLockChipProps {
    /** phone: icon only; tablet: icon and text */
    compact: boolean;
    /** what the locked state holds, e.g. "Gear 12" or "180 W" (tablet only, omitted in a workout) */
    detail?: string;
    /** tapping the chip opens the Ride Menu, where the toggle is */
    onPress: () => void;
}
