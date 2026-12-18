import UIKit
import Capacitor

/**
 The app's bridge view controller. Main.storyboard instantiates this instead
 of Capacitor's own so the local plugins can be registered — Capacitor's
 documented way to add native code without a package: subclass, override
 `capacitorDidLoad`, register. The counterpart of MainActivity.java on
 Android, which registers HomeShortcutPlugin the same way. The packaged
 plugins load from capacitor.config.json on their own.
 */
class MainViewController: CAPBridgeViewController {
    private let nearbyPlay = NearbyPlayPlugin()
    private var gameOrientations: UIInterfaceOrientationMask = .portrait

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { gameOrientations }

    func setLandscapeAllowed(_ allowed: Bool) {
        gameOrientations = allowed ? [.portrait, .landscapeLeft, .landscapeRight] : .portrait
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            // Returning to the collection restores portrait immediately. Enabling
            // rotation leaves the actual orientation to the person's device.
            if !allowed {
                view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: .portrait))
            }
        } else {
            UIViewController.attemptRotationToDeviceOrientation()
        }
    }

    override func capacitorDidLoad() {
        // Mirrors the favourites shelf onto the Home Screen quick actions
        // (issue #114). Registration happens here because the bridge exists
        // by this point and the web view has not loaded yet, so the plugin
        // is in place before any JavaScript can call it.
        bridge?.registerPluginInstance(MatchNotificationsPlugin())
        bridge?.registerPluginInstance(QuickActionsPlugin())
        bridge?.registerPluginInstance(GameOrientationPlugin())
        // Registration is inert: Bluetooth/Wi-Fi discovery and permissions start
        // only when the person explicitly creates or searches for a nearby room.
        bridge?.registerPluginInstance(nearbyPlay)
    }

    // A modal or app switch is not a user exit from the nearby gathering.
    // The plugin observes lifecycle changes and buffers events until return.
    deinit { nearbyPlay.shutdown() }
}

@objc(GameOrientationPlugin)
public class GameOrientationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameOrientationPlugin"
    public let jsName = "GameOrientation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setLandscapeAllowed", returnType: CAPPluginReturnPromise)
    ]

    @objc func setLandscapeAllowed(_ call: CAPPluginCall) {
        let allowed = call.getBool("allowed") ?? false
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController as? MainViewController else {
                call.reject("Game view controller unavailable")
                return
            }
            controller.setLandscapeAllowed(allowed)
            call.resolve()
        }
    }
}
