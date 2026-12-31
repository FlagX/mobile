import React from 'react';
import { render } from '@testing-library/react-native';
import { SlowConnectionNotice } from './SlowConnectionNotice';

describe('SlowConnectionNotice', () => {
    test('renders without a notice', () => {
        expect(() => render(<SlowConnectionNotice displayProps={{}} />)).not.toThrow();
    });

    test('renders with a notice', () => {
        expect(() => render(<SlowConnectionNotice displayProps={{ slowConnectionNotice: { ts: 1 } }} />)).not.toThrow();
    });
});
