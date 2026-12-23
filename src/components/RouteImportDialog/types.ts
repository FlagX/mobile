import { ImportDisplayProps } from 'incyclist-services';
import { ButtonProps } from '../ButtonBar/types';

export interface RouteImportDialogProps {
    onClose: () => void;
}

export interface ExtendedImportDisplayProps extends ImportDisplayProps {
    noRoutesFound?: boolean;
}

export interface RouteImportDialogViewProps {
    compact: boolean;
    displayProps: ExtendedImportDisplayProps;
    selectedIds: string[];
    isSingleImporting: boolean;
    title: string;
    buttons: ButtonProps[];
    onOutsideClick?: () => void;
    showVideoRouteOption: boolean;
    /** Undefined on a device without a file picker. */
    onAddGpx?: () => void;
    onAddVideoRoute: () => void;
    /** Undefined on a device without a folder picker. */
    onSelectFolder?: () => void;
    onAddRouteServer?: () => void;
    /** Opens Route Sharing. The link under the tiles is only shown if provided. */
    onUseRouteSharing?: () => void;
    onToggleRoute: (id: string) => void;
    onSelectAll: () => void;
    onDeselectAll: () => void;
    onConfirmSelection: () => void;
    onDone: () => void;
    onTryAgain: () => void;
    onCancel: () => void;
}