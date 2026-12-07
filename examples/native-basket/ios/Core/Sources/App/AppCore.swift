import Foundation
import NativeStepKit
import Observation

/// Every external dependency of Core (R4). Mobile passes real implementations, Host fixture ones.
public struct Services {
    public var auth: any AuthService
    public var products: any ProductService
    public var orders: any OrderService

    public init(auth: any AuthService, products: any ProductService, orders: any OrderService) {
        self.auth = auth
        self.products = products
        self.orders = orders
    }
}

public enum Route: Equatable, Sendable {
    case product(id: String)
    /// The "Order placed" dialog over the tabs.
    case orderPlaced(id: String)
}

/// What screens ask of the shell. Signing in changes the session, so it is a call rather than a route.
@MainActor
public protocol Router: AnyObject {
    func signedIn(_ user: User)
    func signOut()
    func go(_ route: Route)
    /// Catalog hands a product to the basket through the shell, so catalog does not depend on basket.
    func addToBasket(_ product: Product)
}

/// The single entry point (R3): `AppCore(services:)` builds everything and is the root node.
/// App → Login while signed out; App → Modal → Tabs → { products: Stack → ProductList, basket: Basket } signed in,
/// with OrderPlaced presented on the Modal after an order.
@MainActor @Observable
public final class AppCore: Router, IntrospectionNodeProviding {
    public private(set) var user: User?
    public private(set) var login: LoginViewModel?
    public let modal: ModalNavigator
    public let tabs = TabNavigator(popsToRootOnReselect: true)
    public let products = StackNavigator()
    private let services: Services
    /// The list and one detail per product live as long as AppCore, across sign-out, as the reference's providers do
    /// (profile: Caching): signing in again shows them without fetching again. The basket does not (memory.md).
    private var details: [String: ProductDetailViewModel] = [:]
    private var productList: ProductListViewModel?
    @ObservationIgnored private lazy var basket = BasketViewModel(orders: services.orders, router: self)

    public init(services: Services) {
        self.services = services
        modal = ModalNavigator(base: tabs)
        login = LoginViewModel(auth: services.auth, router: self)
    }

    public func signedIn(_ user: User) {
        self.user = user
        login = nil
        let list = productList ?? ProductListViewModel(products: services.products, router: self)
        productList = list
        products.reset(to: [list])
        tabs.reset(to: [("products", products), ("basket", basket)])
    }

    /// Back to a clean sign-in form and an empty basket (memory.md, "Login after sign-in", "Basket across sign-out").
    /// The service forgets the credentials, so no later request carries them.
    public func signOut() {
        Task { [auth = services.auth] in await auth.signOut() }
        user = nil
        login = LoginViewModel(auth: services.auth, router: self)
        basket = BasketViewModel(orders: services.orders, router: self)
    }

    public func go(_ route: Route) {
        switch route {
        case .product(let id):
            // A page whose load failed is built again, so reopening the product tries again (memory.md).
            let cached = details[id].flatMap { $0.state.error == nil ? $0 : nil }
            let detail = cached ?? ProductDetailViewModel(id: id, products: services.products, router: self)
            details[id] = detail
            products.push(detail)
        case .orderPlaced(let id):
            modal.present(OrderPlacedViewModel(orderId: id))
        }
    }

    public func addToBasket(_ product: Product) {
        basket.send(.add(productId: product.id, name: product.name, priceCents: product.priceCents))
    }

    public var introspectionNode: IntrospectionNode {
        IntrospectionNode(name: "App", state: [String: Int](), child: user == nil ? login?.introspectionNode : modal.introspectionNode)
    }
}
