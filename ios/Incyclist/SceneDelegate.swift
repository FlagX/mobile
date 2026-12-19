import UIKit

// Required for apps built with the iOS 27 SDK: UIKit refuses to launch them without the scene
// life cycle. Incyclist has a single scene (UIApplicationSupportsMultipleScenes is false).
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene,
              let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }

        window = appDelegate.showReactNative(in: windowScene)
    }
}
