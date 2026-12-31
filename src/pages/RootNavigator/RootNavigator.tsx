import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ExitPage } from '../ExitPage';
import { PairingPage } from '../PairingPage';
import { navigationRef  } from '../../services';
import { RoutesPage } from '../RoutesPage/RoutesPage';
import { RidePage } from '../RidePage';
import { VideoDemoPage } from '../VideoDemo/RidePage';
import { NotImplementedPage } from '../NotImplemented/NotImplementedPage';
import { ActivitiesPage } from '../ActivitiesPage';
import { WorkoutsPage } from '../WorkoutsPage';

const Stack = createNativeStackNavigator();

// The pages of the navigation bar share the bar and the background. The platform's default animation
// moves (or zooms) the whole page, the bar included, and shows both pages through each other.
const TAB_OPTIONS = { animation: 'none' } as const;

export const RootNavigator = () => {

    return (
        <NavigationContainer ref={navigationRef}>
            <Stack.Navigator initialRouteName="devices"                 
                screenOptions={{
                    gestureEnabled: false, // Disables iOS swipe-back gesture and default back button behavior
                    headerShown: false,
                    //contentStyle: { backgroundColor: 'black' } // Optional: ensure full-screen look
                }}>
                <Stack.Screen name="main" component={NotImplementedPage} />
                <Stack.Screen name="user" component={NotImplementedPage} />
                <Stack.Screen name="search" component={RoutesPage} options={TAB_OPTIONS} />
                <Stack.Screen name="routes" component={RoutesPage} options={TAB_OPTIONS} />
                <Stack.Screen name="activities" component={ActivitiesPage} options={TAB_OPTIONS} />
                <Stack.Screen name="workouts" component={WorkoutsPage} options={TAB_OPTIONS} />


                <Stack.Screen name="devices" component={PairingPage} />
                <Stack.Screen name="pairing" component={PairingPage} />
                <Stack.Screen name="pairingStart">
                    { ()=> <PairingPage forRide/>} 
                </Stack.Screen>
                
                <Stack.Screen name="exit" component={ExitPage} />
                <Stack.Screen name="videoDemo" component={VideoDemoPage} /> 
                
                <Stack.Screen name='rideDeviceOK'>
                    {() => <RidePage />}
                </Stack.Screen>
                <Stack.Screen name='rideSimulate'>
                    {() => <RidePage simulate={true} />}
                </Stack.Screen>
                <Stack.Screen name='rideGpxTour'>
                    {() => <RidePage />}
                </Stack.Screen>
                <Stack.Screen name='rideWorkout'>
                    {() => <RidePage />}
                </Stack.Screen>
            </Stack.Navigator>
        </NavigationContainer>
    );
};