import Foundation
import NativeStepKit

/// The texts the reference shows for each error code (lib/api.dart `errorMessage`). In Core so both views share it (R9).
public func errorMessage(_ error: AppError) -> String {
    switch error.code {
    case "unauthorized": "Wrong email or password."
    case "not_found": "This product is no longer available."
    case "out_of_stock": "Some items are out of stock."
    default: "Could not reach the server. Try again."
    }
}

/// `$4.50` for 450 (lib/api.dart `formatPrice`).
public func formatPrice(_ cents: Int) -> String {
    "$\(cents / 100).\(String(format: "%02d", cents % 100))"
}

/// The sort control's label for each order (docs/features/sort.md).
public func sortLabel(_ order: SortOrder) -> String {
    switch order {
    case .catalog: "Catalog order"
    case .priceLowHigh: "Price: low to high"
    case .priceHighLow: "Price: high to low"
    }
}
