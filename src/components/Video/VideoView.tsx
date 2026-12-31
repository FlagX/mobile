import React, { memo } from 'react';
import { StyleSheet, View, DimensionValue } from 'react-native';
import { isTV } from '../../bindings/appInfo/channel';
import RNVideo, { BufferConfig, ResizeMode, ViewType } from 'react-native-video';
import { VideoViewProps } from './types';

// Android only. The player default (2500ms) makes a seek take long to be confirmed, as it only
// reports the seek as done once that much data is buffered at the target position.
const BUFFER_CONFIG: BufferConfig = { bufferForPlaybackMs: 1000 };

export const VideoView = memo((props: VideoViewProps) => {
    const {
        src,
        rate,
        paused,
        muted,
        loop,
        hidden,
        width,
        height,
        videoRef,
        reloadKey = 0,
        onLoad,
        onSeek,
        onError,
        onProgress,
        onEnd,
        onBuffer,
        onLoadStart,
    } = props;
    
    return (
        <View style={[styles.container, { width: width as DimensionValue, height: height as DimensionValue }, hidden && styles.hidden]}>
            <RNVideo
                key={reloadKey}
                source={{ uri: src }}
                ref={videoRef}
                style={styles.video}
                resizeMode={ResizeMode.COVER}
                // react-native-video 6.19.0 ignores viewType on Android, hence our patch. Fixed upstream in
                // 6.20.0 (TheWidlarzGroup/react-native-video#4871): with that version, the patch can go.
                viewType={isTV() ? ViewType.TEXTURE : undefined}
                rate={rate}
                paused={paused} 
                muted={muted}
                repeat={loop}
                controls={false}
                playInBackground={false}
                progressUpdateInterval={250}
                bufferConfig={BUFFER_CONFIG}
                // Without this, the Android player pauses the video for good (without changing the paused prop)
                // as soon as another app, e.g. a music player, starts to play sound. iOS ignores the setting
                disableFocus={true}
                preventsDisplaySleepDuringVideoPlayback={true}
                onLoad={onLoad}
                onLoadStart={onLoadStart}
                onSeek={onSeek}
                onError={onError}
                onProgress={onProgress}
                onEnd={onEnd}
                onBuffer={onBuffer}
            />
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        overflow: 'hidden',
    },
    hidden: {
        opacity: 0,
    },
    video: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
});
