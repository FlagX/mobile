import { Platform } from 'react-native';

export type AppChannel = 'desktop' | 'mobile' | 'web' | 'tv' | 'backend';

/**
 * 'tv' on Android TV, Google TV and Fire TV: incyclist-services decides on this what a TV shows.
 * The only place that reads Platform.isTV. In a file of its own, so that components can use it
 * without loading the native modules of the appInfo binding.
 */
export const getChannel = (): AppChannel => (Platform.isTV ? 'tv' : 'mobile');

/** Whether the app is used on a TV, with a remote and from a distance. Only for how something is shown. */
export const isTV = (): boolean => getChannel() === 'tv';
