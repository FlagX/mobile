import React from 'react';
import { render } from '@testing-library/react-native';
import { G } from 'react-native-svg';
import { AvatarMarker } from './AvatarMarker';

// The avatar group is the one carrying the translate/scale transform.
const getAvatarTranslateY = (root: ReturnType<typeof render>['UNSAFE_root']): number => {
    const group = root.findAllByType(G).find(node => typeof node.props.transform === 'string');
    const match = /translate\(\s*[-\d.]+\s*,\s*([-\d.]+)\s*\)/.exec(group?.props.transform ?? '');
    return Number(match?.[1]);
};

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
});
