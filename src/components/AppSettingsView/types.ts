import { OperationConfig, AppsOperation } from '../OperationsSelector/types';

export interface AppSettingsViewProps {
    title: string;
    isConnected: boolean;
    isConnecting: boolean;
    connectButton: () => React.ReactElement;
    operations?: OperationConfig[];
    onDisconnect?: () => void;
    onOperationsChanged?: (operation: AppsOperation, enabled: boolean) => void;
    onBack?: () => void;
    /** TV only: a newly shown Disconnect button takes the focus */
    focusButton?: boolean;
    compact?: boolean;
}