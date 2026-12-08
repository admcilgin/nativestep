import Core
import NativeStepKit

struct HTTPProductService: ProductService {
    let client: APIClient

    func list() async -> Result<[Product], AppError> {
        await client.send("GET", "products")
    }

    func detail(id: String) async -> Result<Product, AppError> {
        await client.send("GET", "products/\(id)")
    }
}
