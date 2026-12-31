export interface RideViewNoticeProps {
    /** one-shot: set by the service (rideViewNotice or svCoverageNotice), then cleared on the
     *  next read - see RideViewNotice.tsx for why it's captured locally */
    notice?: { cause: string } | { ts: number } | null;
    message: string;
    hidden?: boolean;
    /** larger text, so that it can be read from the bike. Shown at the bottom, above the elevation profile,
     *  where it covers neither the dashboard nor the workout */
    prominent?: boolean;
    /** time (ms) after which the notice disappears */
    dismissAfter?: number;
}
