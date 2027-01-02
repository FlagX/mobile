export interface QrCodeProps {
    value: string;
    /** width and height, including the white margin */
    size: number;
}

/** A page that is opened on another device, by scanning its QR code */
export interface QrCodeLink {
    title: string;
    url: string;
    /** the address as a readable text; default: the url */
    addressText?: string;
}

export interface QrCodeDialogProps extends QrCodeLink {
    onClose: () => void;
}
