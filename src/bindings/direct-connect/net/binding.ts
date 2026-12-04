import TcpSocket from 'react-native-tcp-socket';
import type { NetBinding, Socket } from '../types';
import {EventEmitter} from 'events';

// Ensures that every connection attempt ends with 'connect' or 'error', which a deferred
// destroy() relies on
const CONNECT_TIMEOUT = 10000

/**
 * The native module registers a socket id only when its queued connect() runs, and throws an
 * uncaught exception (killing the app) when asked to close an id it does not know. destroy()
 * therefore must not reach native code before 'connect' or 'error' has been received.
 *
 * Do not pass an `interface` connect option: with it, native connect() can fail before the id
 * is registered, and the library then destroys the socket on its own.
 */
class RNSocket extends EventEmitter implements Socket  {
    private socket: TcpSocket.Socket|undefined
    private isConnectCalled = false
    private isConnecting = false
    private isDestroyRequested = false

    constructor() {
        super()
        this.socket = new TcpSocket.Socket();
    }

    connect(port:number, host:string):Socket {
        this.socket?.on('data', data => this.emit('data', data))

        // The native socket's own listener isn't removed until destroy() tears it down, so
        // a late/duplicate native error (e.g. arriving during/after teardown) can still reach
        // here after a caller has already cleared its listeners with removeAllListeners().
        // Unlike the native socket's eventemitter3, this class extends Node's EventEmitter,
        // which throws on emit('error', ...) when nobody is listening - only forward when
        // someone actually is, so a stray late error is dropped instead of crashing the app.
        this.socket?.on('error', err => {
            // the library has already destroyed the socket at this point
            this.isConnecting = false
            if (this.listenerCount('error') > 0)
                this.emit('error', err)
        })
        this.socket?.on('close', () => this.emit('close'))


        this.isConnectCalled = true
        this.isConnecting = true
        this.socket?.connect({host,port,connectTimeout:CONNECT_TIMEOUT},()=>{
              this.onConnected()
        }) as unknown as Socket
        return this
    }

    destroy() {
        this.isDestroyRequested = true
        // onConnected() will close it; if the attempt fails, the library does
        if (this.isConnecting)
            return

        this.release()
    }

    write(data:Buffer):boolean {
        if (this.isDestroyRequested)
            return false
        return this.socket?.write(data)??false
    }

    private onConnected() {
        this.isConnecting = false
        if (this.isDestroyRequested)
            this.release()
        else
            this.emit('connect')
    }

    private release() {
        // a socket on which connect() was never called is unknown to native code
        if (this.isConnectCalled)
            this.socket?.destroy()
        delete this.socket
    }


}

export class ReactNativeNetBinding implements NetBinding {
    createSocket(): Socket {
       
        // We cast/wrap because the library is 99% compatible with your interface
        return new RNSocket()
    }
}
