/**
 * Checks and normalizes the text of a number field on every keystroke, the way the desktop app
 * does (web-ui EditNumber): both `,` and `.` are read as the decimal separator, and there are no
 * thousands separators.
 *
 * With a region that uses a decimal comma (e.g. German), the iOS number pad only offers ",", so
 * the comma has to work. Only the first comma becomes a point: a second separator, as in
 * "1.234,5" or "12,5,3", leaves no valid number and the keystroke is refused, instead of a
 * shortened number being saved silently.
 *
 * @param text the text of the field after the keystroke
 * @returns the text to show in the field, with a decimal comma turned into a point; '' for an
 *          empty field; null if the text is not a number - keep the previous text then
 */
export const normalizeNumberInput = (text: string): string | null => {
    if (text.trim() === '') return '';
    const normalized = text.replace(',', '.');
    return Number.isNaN(Number(normalized)) ? null : normalized;
};
