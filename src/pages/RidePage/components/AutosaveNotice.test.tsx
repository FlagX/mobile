import React from 'react';
import { render } from '@testing-library/react-native';
import { AutosaveNotice } from './AutosaveNotice';

describe('AutosaveNotice', () => {
    test('renders without a notice', () => {
        expect(() => render(<AutosaveNotice displayProps={{}} />)).not.toThrow();
    });

    test('renders with a notice', () => {
        expect(() => render(<AutosaveNotice displayProps={{ autosaveNotice: { ts: 1 } }} />)).not.toThrow();
    });
});
