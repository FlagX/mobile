import React, { useCallback, useEffect, useRef, useState } from 'react'


import { getDevicesPageService, MobilePairingPageService, PairingDisplayProps, IObserver } from 'incyclist-services'
import { ErrorBoundary, MainBackground } from '../../components'
import { useLogging,useUnmountEffect } from '../../hooks'
import { PairingPageView } from './View'
import { Platform } from 'react-native'
import { PairingPageProps } from './types'
import { useBlePermissionRequest } from './useBlePermissionRequest'
import { useBluetoothAccess } from './useBluetoothAccess'
import { useCancelRideOnBack } from './useCancelRideOnBack'


const initialProps:PairingDisplayProps = { 
    title: undefined, 
    showInterfaceSettings:undefined,
    capabilities: {top: [],bottom:[]},
    interfaces: [],
    buttons:[]
    
}



export const PairingPage = ( {forRide}:PairingPageProps) => {

    const [props, setProps] = useState<PairingDisplayProps>(initialProps)
    const refObserver = useRef<IObserver|null|undefined>(null)

    // getDevicesPageService() dispatches by platform and so is typed as the union of both
    // platforms' page services; this file only ever runs on the mobile channel, so it's always
    // actually a MobilePairingPageService - narrowed here so getPageDisplayProperties() below is
    // typed as plain PairingDisplayProps, not the desktop-shaped union.
    const service = getDevicesPageService() as MobilePairingPageService
    const {logError,logEvent} = useLogging('PairingPage')

    

    const onUpdate = useCallback(() => {
        
        const updated = service.getPageDisplayProperties()
        if (updated) {
            setProps(updated)
            
        }
    },[service])


    useEffect(() => {
        if (!service || refObserver.current)
            return

        let observer
        try {

            refObserver.current = observer = service?.openPage(forRide)
            observer.on('page-update', onUpdate)

            onUpdate()
        }
        catch(err:any) {
            logError(err,'init effect')
        }


    }, [service, logError, logEvent, onUpdate, forRide])

    const permission = useBlePermissionRequest(forRide)
    const onBluetoothAction = useBluetoothAccess(service, permission.request)
    useCancelRideOnBack(forRide, props.buttons, props.helper)

    useUnmountEffect( ()=> {
        service.closePage()        
    })

    if (!refObserver.current) {
        return <MainBackground />
    }

    const showExit = Platform.OS==='android'
    return  (
    <ErrorBoundary>
        <PairingPageView
            {...props}
            showExit={showExit}
            onBluetoothAction={onBluetoothAction}
            locationPermission={permission.explaining ? permission : undefined}
        />
    </ErrorBoundary>
    )

}

