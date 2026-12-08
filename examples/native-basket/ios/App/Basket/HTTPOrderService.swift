import Core
import NativeStepKit

struct HTTPOrderService: OrderService {
    let client: APIClient

    func place(items: [OrderItem]) async -> Result<PlacedOrder, AppError> {
        await client.send("POST", "orders", body: ["items": items])
    }
}
