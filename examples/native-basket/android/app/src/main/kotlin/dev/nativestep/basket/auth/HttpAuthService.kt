package dev.nativestep.basket.auth

import dev.nativestep.basket.shared.ApiClient
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

class HttpAuthService(private val client: ApiClient) : AuthService {
    @Serializable
    private data class Credentials(val email: String, val password: String)

    override suspend fun signIn(email: String, password: String): Result<User> =
        client.send("POST", "auth/login", User.serializer(), Json.encodeToString(Credentials.serializer(), Credentials(email, password)))
            .onSuccess { client.signedIn(it.token) }

    override suspend fun signOut() = client.signedOut()
}
