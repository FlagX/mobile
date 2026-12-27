import React, { FC } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { DeviceSelectionItemProps } from 'incyclist-services';

import WifiIcon from '../../assets/icons/wifi.svg';
import BleIcon from '../../assets/icons/ble.svg';
import { colors,textSizes } from '../../theme'
import { useLongPressDelete, DELETE_LONG_PRESS_MS } from '../../hooks'

type ComponentProps = DeviceSelectionItemProps &  {
    disabled?: boolean
}

const DeviceEntry: FC<ComponentProps> = ({
    connectState,
    deviceName,
    value,
    disabled,
    interface: deviceInterface,
    isSelected,
    onClick,
    onDelete,
}) => {

    const renderConnectState = () => {
    switch (connectState) {
        case 'connecting':
            return <ActivityIndicator size={textSizes.listEntry-4} color="#fff" />; // Visual scanning impression
        case 'connected':
            return <Text style={[styles.statusIcon,disabled && styles.disabled]}>✔</Text>; // Green checkmark
        case 'failed':
            return <Text style={[styles.statusIcon, disabled  ? styles.disabled : styles.failed]}>✕</Text>; // Red X
        default:
            return <Text style={[styles.statusIcon, disabled && styles.disabled]}> </Text>;
    }
    };

  const InterfaceIcon = deviceInterface === 'wifi' ? WifiIcon : BleIcon;

    // Delete is offered by a long press (no swipe: a stray swipe must not offer or trigger a delete).
    // Not offered when the row is disabled ("Disable All" checked) or no onDelete handler is wired.
    const deleteAction = useLongPressDelete('devices', !!onDelete && !disabled);

    const handlePress = () => {
        deleteAction.close();
        onClick?.();
    };

    const handleDelete = () => {
        deleteAction.onDeletePressed();
        onDelete?.();
    };

    return (
        <View style={styles.row}>
            <TouchableOpacity
                disabled={disabled}
                onPress={disabled ? undefined : handlePress}
                onLongPress={deleteAction.onLongPress}
                delayLongPress={DELETE_LONG_PRESS_MS}
                {...deleteAction.tvRowProps}
                style={[styles.container, styles.rowContent, (isSelected&&!disabled) && styles.selected, deleteAction.open && styles.longPressed]}
            >

                <View style={styles.colState}>
                    {renderConnectState()}
                </View>

                <View style={styles.colDeviceName}>
                    <Text style={[styles.deviceName,disabled && styles.disabled]} >{deviceName}</Text>
                </View>

                <View style={styles.value}>
                    <Text style={[styles.deviceName,disabled && styles.disabled]}>{value??' '}</Text>
                </View>

                <View style={styles.colInterface}>
                    <InterfaceIcon width={20} height={20} fill="#fff" style={styles.interfaceIcon} />
                </View>
            </TouchableOpacity>
            {deleteAction.open && (
                <View {...deleteAction.tvDeleteAreaProps}>
                    <TouchableOpacity style={styles.deleteAction} onPress={handleDelete} hasTVPreferredFocus={deleteAction.focusDelete}>
                        <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowContent: {
    flex: 1,
  },
  longPressed: {
    borderWidth: 2,
    borderColor: colors.buttonPrimary,
  },
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 8,
    // borderBottomWidth: 1,
    // borderBottomColor: colors.listSeparator
  },
  colState: {
    width: textSizes.listEntry,
    height: textSizes.listEntry,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colDeviceName: {
    flex:1,
  },
  disabled: {
    color: colors.disabled
  },
  colInterface: {
    width: textSizes.listEntry,
    height: textSizes.listEntry,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  selected: {
    backgroundColor: colors.selected
  },
  deviceName: {
    color: '#fff',
    fontSize: textSizes.listEntry,
  },
  value: {
    color: '#fff',
    fontSize: textSizes.listEntry,
    alignItems: 'center',
  },
  statusIcon: {
    fontSize: textSizes.listEntry,
    justifyContent: 'center',
    alignItems: 'center',    
    color: 'green', // Green checkmark
  },
  failed: {
    color: 'red', // Red X
  },
  interfaceIcon: {
    marginLeft: 5,
  },
  deleteAction: {
    backgroundColor: colors.error,
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    paddingVertical: 8,
  },
  deleteText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});

export default DeviceEntry;
