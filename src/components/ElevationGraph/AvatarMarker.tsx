import React, { useMemo } from 'react';
import { G, Path, Circle } from 'react-native-svg';
import { AvatarConfig } from './types';
import {
    AVATAR_VIEWBOX,
    AVATAR_DEFAULT_COLORS,
    MALE_AVATAR_PATHS,
    AvatarColors,
} from '../../assets/avatars/male-paths';
import { AvatarOutline } from '../../assets/avatars/AvatarOutline';

interface AvatarMarkerProps {
    cx: number; // Pixel x position for the anchor dot
    cy: number; // Pixel y position for the anchor dot
    avatar?: AvatarConfig;
    size?: number; // Target height for the avatar
    canvasWidth?: number; // Width of the graph canvas; keeps the avatar inside it horizontally
    isCurrentUser?: boolean;
}

/**
 * Left edge of the avatar: centred over cx, but moved inwards where that would cut it off at the
 * left or right edge of the canvas (start and end of a route). Without a canvas width it stays
 * centred.
 */
const getAvatarX = (cx: number, avatarWidth: number, canvasWidth: number | undefined): number => {
    const centred = cx - avatarWidth / 2;
    if (canvasWidth === undefined) return centred;

    return Math.min(Math.max(0, centred), Math.max(0, canvasWidth - avatarWidth));
};

export const AvatarMarker = ({
    cx,
    cy,
    avatar,
    size = 40,
    canvasWidth,
    isCurrentUser: _isCurrentUser,
}: AvatarMarkerProps) => {
    const avatarColors: AvatarColors = useMemo(() => {
        return {
            ...AVATAR_DEFAULT_COLORS,
            ...avatar,
        };
    }, [avatar]);

    // Parse viewBox to get original width/height ratio
    const viewBoxParts = AVATAR_VIEWBOX.split(' ').map(Number);
    const originalWidth = viewBoxParts[2];
    const originalHeight = viewBoxParts[3];

    // size is the target height for the avatar
    const avatarHeight = size;
    const avatarWidth = avatarHeight * (originalWidth / originalHeight);

    // Position avatar: centered horizontally over cx, bottom edge just above cy - but never above
    // the top of the canvas, which would crop it. If there isn't room, it overlaps the line instead.
    // The anchor dot stays at cx, only the avatar is kept inside the canvas.
    const avatarX = getAvatarX(cx, avatarWidth, canvasWidth);
    const avatarY = Math.max(0, cy - avatarHeight);

    const helmetOverride = avatar?.helmet;

    // Calculate scale factor for the avatar paths
    const scaleX = avatarWidth / originalWidth;
    const scaleY = avatarHeight / originalHeight;

    return (
        <G>
            {/* Anchor dot */}
            <Circle
                cx={cx}
                cy={cy}
                r={3}
                fill="#F2B705" // Gold fill
                stroke="#1A1A1A" // Dark stroke
                strokeWidth={1}
            />

            {/* Avatar - using G with transform instead of nested Svg */}
            <G 
                transform={`translate(${avatarX}, ${avatarY}) scale(${scaleX}, ${scaleY})`}
                className="avatar_male"
            >
                <AvatarOutline scale={scaleY} />
                {MALE_AVATAR_PATHS.map((pathDef) => (
                    <Path
                        key={pathDef.id}
                        d={pathDef.d}
                        fill={
                            pathDef.fillKey === 'helmOuter' && helmetOverride
                                ? helmetOverride
                                : avatarColors[pathDef.fillKey]
                        }
                    />
                ))}
            </G>
        </G>
    );
};
