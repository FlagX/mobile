import type { ChipRef } from '../ChipSelect';

export type AppsOperation =
    | 'ActivityUpload'
    | 'WorkoutUpload'
    | 'WorkoutDownload'
    | 'RouteDownload'
    | 'ActivityDownload';

export interface OperationConfig {
    operation: AppsOperation;
    enabled: boolean;
}

export interface OperationsSelectorProps {
    operations?: OperationConfig[];
    onChanged?: (operation: AppsOperation, enabled: boolean) => void;
    compact?: boolean;
    /** The first operation's first chip, see ChipSelect */
    firstChipRef?: ChipRef;
}