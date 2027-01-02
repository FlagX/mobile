import qrcode from 'qrcode-generator';

/** White margin around the code, in modules, as the QR code standard asks for */
export const QUIET_ZONE = 4;

export interface QrCodePath {
    /** SVG path of the dark modules, one unit per module */
    path: string;
    /** width and height in modules, including the margin */
    size: number;
}

export const getQrCodePath = (value: string): QrCodePath => {
    // 0: the smallest code that fits. A screen has no dirt or scratches, so the lowest error
    // correction is enough - it gives the largest modules, which are easier to scan from a distance
    const code = qrcode(0, 'L');
    code.addData(value);
    code.make();

    const count = code.getModuleCount();
    let path = '';
    for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
            if (!code.isDark(row, col)) continue;
            const start = col;
            while (col + 1 < count && code.isDark(row, col + 1)) col++;
            const length = col - start + 1;
            path += `M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${length}v1h-${length}z`;
        }
    }
    return { path, size: count + 2 * QUIET_ZONE };
};
