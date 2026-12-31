import Capacitor
import StoreKit
import UIKit

/// Step Sync Pro, sold through the App Store. The game calls this as "Store",
/// see src/shop.js. Apple keeps the receipts, so nothing is saved here.
@objc(StorePlugin)
public class StorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePlugin"
    public let jsName = "Store"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise)
    ]
    // The same names have to exist in App Store Connect.
    static let ids = ["monthly", "yearly", "lifetime"].map { "site.mamar.stepsync.pro." + $0 }
    private var updates: Task<Void, Never>?

    override public func load() {
        // Renewals, refunds and purchases a parent approved arrive here.
        updates = Task { [weak self] in
            for await update in Transaction.updates {
                if case .verified(let transaction) = update {
                    await transaction.finish()
                }
                let pro = await Self.owned()
                self?.notifyListeners("changed", data: ["pro": pro])
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    /// Whether a purchase signed by Apple is active right now.
    static func owned() async -> Bool {
        for await entitlement in Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement,
               ids.contains(transaction.productID),
               transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }

    @objc func status(_ call: CAPPluginCall) {
        Task { call.resolve(["pro": await Self.owned()]) }
    }

    @objc func products(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: Self.ids)
                call.resolve(["products": products.map { product -> [String: Any] in
                    [
                        "id": product.id,
                        "name": product.displayName,
                        "price": product.displayPrice,
                        "period": Self.period(product.subscription?.subscriptionPeriod)
                    ]
                }])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    private static func period(_ period: Product.SubscriptionPeriod?) -> String {
        guard let period else { return "" }
        let unit: String
        switch period.unit {
        case .day: unit = "day"
        case .week: unit = "week"
        case .month: unit = "month"
        case .year: unit = "year"
        @unknown default: return ""
        }
        return period.value == 1 ? unit : "\(period.value) \(unit)s"
    }

    @objc func buy(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), Self.ids.contains(id) else {
            call.reject("Unknown product")
            return
        }
        Task { @MainActor in
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("This product is not available right now")
                    return
                }
                switch try await product.purchase() {
                case .success(.verified(let transaction)):
                    await transaction.finish()
                    call.resolve(["result": "bought", "pro": true])
                case .success(.unverified):
                    call.reject("The App Store could not confirm the purchase")
                case .userCancelled:
                    call.resolve(["result": "cancelled", "pro": await Self.owned()])
                case .pending:
                    call.resolve(["result": "pending", "pro": await Self.owned()])
                @unknown default:
                    call.reject("Unknown answer from the App Store")
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
            } catch StoreKitError.userCancelled {
                // Whatever the phone already knows still counts.
            } catch {
                call.reject(error.localizedDescription)
                return
            }
            call.resolve(["pro": await Self.owned()])
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor [weak self] in
            guard let scene = self?.bridge?.viewController?.view.window?.windowScene else {
                call.reject("No window")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }
}
