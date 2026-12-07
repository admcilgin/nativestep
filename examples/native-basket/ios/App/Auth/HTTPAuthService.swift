import Core
import NativeStepKit

struct HTTPAuthService: AuthService {
    let client: APIClient

    private struct Credentials: Encodable, Sendable {
        var email: String
        var password: String
    }

    func signIn(email: String, password: String) async -> Result<User, AppError> {
        let result: Result<User, AppError> = await client.send("POST", "auth/login", body: Credentials(email: email, password: password))
        if case .success(let user) = result { await client.signedIn(token: user.token) }
        return result
    }

    func signOut() async { await client.signedOut() }
}
