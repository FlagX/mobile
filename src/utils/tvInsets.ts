import { isTV } from '../bindings/appInfo/channel';

/** Some TVs cut off the edges of the picture without reporting it. About 3% of the screen per side. */
export const TV_INSETS = { top: 12, bottom: 12, left: 24, right: 24 };

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

/**
 * The margin that text and buttons keep from the edges of a TV. For the ride pages, which fill the
 * whole screen and don't use the safe area; everything else gets it from TvSafeArea.
 */
export const getTvInsets = () => (isTV() ? TV_INSETS : NO_INSETS);
