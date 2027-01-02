import React, { useMemo } from 'react';
import { Svg, Path, Rect } from 'react-native-svg';
import { QrCodeProps } from './types';
import { getQrCodePath } from './utils';

export const QrCode = ({ value, size }: QrCodeProps) => {
    const code = useMemo(() => getQrCodePath(value), [value]);

    // always dark on white, whatever the theme: not every scanner reads inverted codes
    return (
        <Svg width={size} height={size} viewBox={`0 0 ${code.size} ${code.size}`}>
            <Rect width={code.size} height={code.size} fill="#ffffff" />
            <Path d={code.path} fill="#000000" />
        </Svg>
    );
};
