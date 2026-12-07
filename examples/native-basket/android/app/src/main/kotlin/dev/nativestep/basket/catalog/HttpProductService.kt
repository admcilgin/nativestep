package dev.nativestep.basket.catalog

import dev.nativestep.basket.shared.ApiClient
import kotlinx.serialization.builtins.ListSerializer

class HttpProductService(private val client: ApiClient) : ProductService {
    override suspend fun list(): Result<List<Product>> = client.send("GET", "products", ListSerializer(Product.serializer()))
    override suspend fun detail(id: String): Result<Product> = client.send("GET", "products/$id", Product.serializer())
}
