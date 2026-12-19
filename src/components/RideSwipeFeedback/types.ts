export interface RideSwipeFeedbackProps {
    visible: boolean;
    message: string;
    /** When set, the toast shows an UNDO button that calls this (burst undo of step/load swipes). */
    onUndo?: () => void;
}
