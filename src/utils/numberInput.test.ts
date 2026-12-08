import { normalizeNumberInput } from './numberInput';

describe('normalizeNumberInput', () => {
    it('keeps a number with a decimal point', () => {
        expect(normalizeNumberInput('12.5')).toBe('12.5');
    });

    it('turns a decimal comma into a point', () => {
        expect(normalizeNumberInput('12,5')).toBe('12.5');
    });

    it('keeps a trailing separator while the number is typed', () => {
        expect(normalizeNumberInput('12,')).toBe('12.');
        expect(normalizeNumberInput('12.')).toBe('12.');
    });

    it('returns an empty string for an empty field', () => {
        expect(normalizeNumberInput('')).toBe('');
        expect(normalizeNumberInput('  ')).toBe('');
    });

    it.each(['1.234,5', '1,234.5', '12,5,3', '12abc', 'abc'])('refuses %s', (text) => {
        expect(normalizeNumberInput(text)).toBeNull();
    });
});
