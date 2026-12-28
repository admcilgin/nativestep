package dev.nativestep.basket.catalog

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import dev.nativestep.basket.shared.errorMessage
import dev.nativestep.basket.shared.formatPrice
import dev.nativestep.basket.shared.sortLabel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProductListScreen(vm: ProductListViewModel) {
    val state by vm.state.collectAsState()
    val error = state.error
    // The outer Scaffold already pads for the status bar.
    Column {
        TopAppBar(
            title = { Text("Products") },
            actions = {
                IconButton(onClick = { vm.send(ProductListViewModel.Action.SignOut) }, Modifier.testTag("signOut")) {
                    Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = "Sign out")
                }
            },
            windowInsets = WindowInsets(0),
        )
        when {
            state.listShown -> PullToRefreshBox(
                isRefreshing = state.loading,
                onRefresh = { vm.send(ProductListViewModel.Action.Refresh) },
                modifier = Modifier.fillMaxSize(),
            ) {
                LazyColumn(Modifier.fillMaxSize()) {
                    item {
                        Row(
                            Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            OutlinedTextField(
                                value = state.query,
                                onValueChange = { vm.send(ProductListViewModel.Action.Search(it)) },
                                placeholder = { Text("Search products") },
                                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                            )
                            SortMenu(state.sort) { vm.send(ProductListViewModel.Action.Sort(it)) }
                        }
                    }
                    when {
                        state.products.isEmpty() -> item { Text("No products yet.", Modifier.padding(24.dp)) }
                        state.results.isEmpty() -> item { Text("No products match \"${vm.searchText}\".", Modifier.padding(24.dp)) }
                    }
                    items(state.results, key = { it.id }) { product ->
                        ListItem(
                            headlineContent = { Text(product.name) },
                            supportingContent = { Text(formatPrice(product.priceCents)) },
                            trailingContent = { Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null) },
                            modifier = Modifier.testTag("openProduct:${product.id}").clickable { vm.send(ProductListViewModel.Action.OpenProduct(product.id)) },
                        )
                    }
                }
            }
            error != null && !state.loading -> Column(
                Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(errorMessage(error))
                OutlinedButton(onClick = { vm.send(ProductListViewModel.Action.Retry) }, Modifier.testTag("retry")) { Text("Retry") }
            }
            else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    }
}

/** The sort control next to the search field: a button opening the three orders, the current one checked. */
@Composable
private fun SortMenu(current: SortOrder, onSort: (SortOrder) -> Unit) {
    // Only whether the menu is open lives in the view; the order itself is the ViewModel's (R9).
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }, Modifier.testTag("sort")) {
            Icon(Icons.AutoMirrored.Filled.List, contentDescription = "Sort")
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            SortOrder.entries.forEach { order ->
                DropdownMenuItem(
                    text = { Text(sortLabel(order)) },
                    onClick = {
                        open = false
                        onSort(order)
                    },
                    trailingIcon = { if (order == current) Icon(Icons.Filled.Check, contentDescription = "Selected") },
                )
            }
        }
    }
}
