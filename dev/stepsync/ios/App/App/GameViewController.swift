import Capacitor
import UIKit

/// The web view with the game in it.
class GameViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(StorePlugin())
        webView?.allowsLinkPreview = false
        webView?.scrollView.bounces = false
    }

    // Nobody touches the screen while playing with their feet.
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
