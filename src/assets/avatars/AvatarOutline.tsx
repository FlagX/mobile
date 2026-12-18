import React from 'react';
import { Path } from 'react-native-svg';
import { MALE_AVATAR_PATHS } from './male-paths';

// Visible width (px) of the dark outline and of the white halo around it. A fill colour alone is
// never readable on every map (light colors vanish on roads, dark ones on forest), the outline is.
const OUTLINE_PX = 1.5;
const HALO_PX = 2;
const OUTLINE_COLOR = '#1A1A1A';
const HALO_COLOR = '#FFFFFF';

interface AvatarOutlineProps {
    // Scale from avatar viewBox units to px; stroke widths are given in viewBox units
    scale: number;
}

// Stroke-only copy of the avatar paths. Render it *before* the filled paths: the filled paths cover
// the inner half of every stroke, only the outer edge around the silhouette remains visible.
export const AvatarOutline = ({ scale }: AvatarOutlineProps) => {
    const outlineWidth = (OUTLINE_PX * 2) / scale;
    const haloWidth = ((OUTLINE_PX + HALO_PX) * 2) / scale;

    return (
        <>
            {MALE_AVATAR_PATHS.map((pathDef) => (
                <Path
                    key={`halo-${pathDef.id}`}
                    d={pathDef.d}
                    fill="none"
                    stroke={HALO_COLOR}
                    strokeWidth={haloWidth}
                    strokeLinejoin="round"
                />
            ))}
            {MALE_AVATAR_PATHS.map((pathDef) => (
                <Path
                    key={`outline-${pathDef.id}`}
                    d={pathDef.d}
                    fill="none"
                    stroke={OUTLINE_COLOR}
                    strokeWidth={outlineWidth}
                    strokeLinejoin="round"
                />
            ))}
        </>
    );
};
