import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    var reactNativeDelegate: ReactNativeDelegate?
    var reactNativeFactory: RCTReactNativeFactory?

    func application(
        _ application: UIApplication, 
        supportedInterfaceOrientationsFor window: UIWindow? ) -> UIInterfaceOrientationMask {
      return .landscape
    }
	
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let delegate = ReactNativeDelegate()
        let factory = RCTReactNativeFactory(delegate: delegate)
        delegate.dependencyProvider = RCTAppDependencyProvider()

        reactNativeDelegate = delegate
        reactNativeFactory = factory

        // The window is created once a scene connects, see SceneDelegate
        return true
    }

    // Shows the app in the scene that has just connected. iOS may disconnect the scene while the
    // app is in the background and connect a new one later. The window is kept and moved to the
    // new scene then, so that the app continues where it was instead of mounting again.
    func showReactNative(in windowScene: UIWindowScene) -> UIWindow {
        if let window = window {
            window.windowScene = windowScene
            window.makeKeyAndVisible()
            return window
        }

        let newWindow = UIWindow(windowScene: windowScene)
        window = newWindow
        reactNativeFactory?.startReactNative(
            withModuleName: "Incyclist",
            in: newWindow,
            launchOptions: nil
        )
        return newWindow
    }

    func application(
        _ application: UIApplication,
        handleEventsForBackgroundURLSession identifier: String,
        completionHandler: @escaping () -> Void) {
        RNBackgroundDownloader.setCompletionHandlerWithIdentifier(identifier, completionHandler: completionHandler)
    }    
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
    // 0.83.1 uses bundleURL() as the primary source for the factory
    override func bundleURL() -> URL? {
        let defaults = UserDefaults.standard
        
        // 1. Check for the dynamic bundle path in UserDefaults
        if let bundlePath = defaults.string(forKey: "active_bundle_path") {
            let bundleURL = URL(fileURLWithPath: bundlePath).appendingPathComponent("main.jsbundle")
            
            if FileManager.default.fileExists(atPath: bundleURL.path) {
                return bundleURL
            }
        }

        // 2. Fallback to default behavior (Metro in Debug, main.jsbundle in Release)
        #if DEBUG
            return RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
        #else
            return Bundle.main.url(forResource: "main", withExtension: "jsbundle")
        #endif
      
    }

    // Explicitly point sourceURL to our bundleURL logic for backward compatibility
    override func sourceURL(for bridge: RCTBridge) -> URL? {
        return self.bundleURL()
    }
}
