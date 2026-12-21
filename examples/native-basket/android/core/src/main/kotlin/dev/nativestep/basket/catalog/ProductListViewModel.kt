package dev.nativestep.basket.catalog

import dev.nativestep.basket.app.Route
import dev.nativestep.basket.app.Router
import dev.nativestep.kit.AppError
import dev.nativestep.kit.Effect
import dev.nativestep.kit.EffectRunner
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable

/** The order the products are shown in (docs/features/sort.md). Same names on iOS (R12). */
@Serializable
enum class SortOrder { catalog, priceLowHigh, priceHighLow }

/** The products tab's first screen. It loads the list as soon as it exists, as the reference does when it is shown. */
class ProductListViewModel(
    private val products: ProductService,
    private val router: Router,
    internal val effects: EffectRunner,
) {
    @Serializable
    data class Item(val id: String, val name: String, val priceCents: Int)

    @Serializable
    data class State(
        val products: List<Item> = emptyList(),
        /** The search as typed, and the products it shows, in catalog order (docs/features/search.md). */
        val query: String = "",
        val results: List<Item> = emptyList(),
        /** The chosen order, applied to the results after the search; kept across refreshes. */
        val sort: SortOrder = SortOrder.catalog,
        val loading: Boolean = false,
        val error: AppError? = null,
        /** True while a loaded list is on screen, empty or not, refreshing or not. Decides `refresh` against no action. */
        val listShown: Boolean = false,
    )

    sealed interface Action {
        data object Load : Action
        data object Refresh : Action
        data object Retry : Action
        data class OpenProduct(val id: String) : Action
        data class Search(val query: String) : Action
        data class Sort(val order: SortOrder) : Action
        data object SignOut : Action
    }

    private sealed interface Message {
        data class Act(val action: Action) : Message
        data class Loaded(val result: Result<List<Product>>) : Message
    }

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state.asStateFlow()

    /** The search without the spaces around it: what the filter matches and the "no match" message shows. */
    val searchText: String get() = _state.value.query.trim()

    init {
        send(Action.Load)
    }

    fun send(action: Action) = handle(Message.Act(action))

    private fun handle(message: Message) {
        update(message).forEach { effect -> effects.run(effect) { handle(it) } }
    }

    /** State changes only here (R8). The results follow the products, the search and the order after every message. */
    private fun update(message: Message): List<Effect<Message>> = step(message).also {
        // Both lowercased, then compared char by char, as on iOS (R12).
        val text = searchText.lowercase()
        _state.update { s ->
            val found = if (text.isEmpty()) s.products else s.products.filter { it.name.lowercase().contains(text) }
            // sortedBy is stable: equal prices keep catalog order.
            s.copy(results = when (s.sort) {
                SortOrder.catalog -> found
                SortOrder.priceLowHigh -> found.sortedBy { it.priceCents }
                SortOrder.priceHighLow -> found.sortedByDescending { it.priceCents }
            })
        }
    }

    private fun step(message: Message): List<Effect<Message>> = when (message) {
        is Message.Act -> when (val action = message.action) {
            is Action.Search -> {
                _state.update { it.copy(query = action.query) }
                emptyList()
            }
            is Action.Sort -> {
                _state.update { it.copy(sort = action.order) }
                emptyList()
            }
            is Action.OpenProduct -> {
                router.go(Route.Product(action.id))
                emptyList()
            }
            Action.SignOut -> {
                router.signOut()
                emptyList()
            }
            // Load (on creation), Refresh (list shown, keeps it) and Retry (after an error) all reload.
            else ->
                if (_state.value.loading) emptyList() else {
                    _state.update { it.copy(loading = true, error = null) }
                    listOf(suspend { Message.Loaded(products.list()) })
                }
        }
        is Message.Loaded -> {
            message.result
                .onSuccess { list ->
                    _state.update { s -> s.copy(loading = false, listShown = true, products = list.map { Item(it.id, it.name, it.priceCents) }) }
                }
                // The reference shows the error alone, also when a refresh fails.
                .onFailure { e ->
                    _state.update { it.copy(loading = false, listShown = false, error = AppError.from(e), products = emptyList()) }
                }
            emptyList()
        }
    }
}
