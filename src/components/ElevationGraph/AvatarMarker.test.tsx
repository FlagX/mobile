import React from 'react';
import { render } from '@testing-library/react-native';
import { G } from 'react-native-svg';
import { AvatarMarker } from './AvatarMarker';
import { AVATAR_VIEWBOX } from '../../assets/avatars/male-paths';

// The avatar group is the one carrying the translate/scale transform.
const getAvatarTranslate = (root: ReturnType<typeof render>['UNSAFE_root']): { x: number, y: number } => {
    const group = root.findAllByType(G).find(node => typeof node.props.transform === 'string');
    const match = /translate\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(group?.props.transform ?? '');
    return { x: Number(match?.[1]), y: Number(match?.[2]) };
};
const getAvatarTranslateY = (root: ReturnType<typeof render>['UNSAFE_root']): number => getAvatarTranslate(root).y;
const getAvatarTranslateX = (root: ReturnType<typeof render>['UNSAFE_root']): number => getAvatarTranslate(root).x;

const [, , viewBoxWidth, viewBoxHeight] = AVATAR_VIEWBOX.split(' ').map(Number);
const avatarWidthFor = (size: number) => size * (viewBoxWidth / viewBoxHeight);

describe('AvatarMarker', () => {
    it('renders without crashing', () => {
        const { toJSON } = render(<AvatarMarker cx={50} cy={60} />);
        expect(toJSON()).not.toBeNull();
    });

    it('stands on the anchor point when there is room above it', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={50} cy={60} size={40} />);
        expect(getAvatarTranslateY(UNSAFE_root)).toBe(20);
    });

    it('is kept inside the canvas when the anchor point is too close to the top', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={50} cy={15} size={20} />);
        expect(getAvatarTranslateY(UNSAFE_root)).toBe(0);
    });

    it('is centred over the anchor point when there is room on both sides', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={100} cy={60} size={20} canvasWidth={300} />);
        expect(getAvatarTranslateX(UNSAFE_root)).toBeCloseTo(100 - avatarWidthFor(20) / 2);
    });

    it('is kept inside the canvas at the start of the route (left edge)', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={1} cy={60} size={20} canvasWidth={300} />);
        expect(getAvatarTranslateX(UNSAFE_root)).toBe(0);
    });

    it('is kept inside the canvas at the end of the route (right edge)', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={299} cy={60} size={20} canvasWidth={300} />);
        expect(getAvatarTranslateX(UNSAFE_root)).toBeCloseTo(300 - avatarWidthFor(20));
    });

    it('stays centred without a canvas width', () => {
        const { UNSAFE_root } = render(<AvatarMarker cx={1} cy={60} size={20} />);
        expect(getAvatarTranslateX(UNSAFE_root)).toBeCloseTo(1 - avatarWidthFor(20) / 2);
    });
});
