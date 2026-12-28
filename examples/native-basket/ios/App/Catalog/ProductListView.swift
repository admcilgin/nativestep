import Core
import SwiftUI

struct ProductListView: View {
    let vm: ProductListViewModel

    var body: some View {
        Group {
            if vm.state.listShown {
                Group {
                    if vm.state.products.isEmpty {
                        message("No products yet.")
                    } else if vm.state.results.isEmpty {
                        message("No products match \"\(vm.searchText)\".")
                    } else {
                        List(vm.state.results, id: \.id) { product in
                            // A button, not a NavigationLink: the push happens in Core (R14); the chevron is drawn here.
                            Button { vm.send(.openProduct(id: product.id)) } label: {
                                HStack {
                                    VStack(alignment: .leading) {
                                        Text(product.name)
                                        Text(formatPrice(product.priceCents)).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("openProduct:\(product.id)")
                        }
                    }
                }
                .refreshable { await refresh() }
                // Always shown, as on Android: the default drawer hides the field on a short list and after a pop.
                .searchable(text: query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search products")
            } else if let error = vm.state.error, !vm.state.loading {
                VStack(spacing: 12) {
                    Text(errorMessage(error))
                    Button("Retry") { vm.send(.retry) }.buttonStyle(.bordered).accessibilityIdentifier("retry")
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle("Products")
        .toolbar {
            // Shown with the search field, as the doc asks.
            if vm.state.listShown {
                Menu("Sort", systemImage: "arrow.up.arrow.down") {
                    Picker("Sort", selection: sort) {
                        ForEach(Core.SortOrder.allCases, id: \.self) { Text(sortLabel($0)).tag($0) }
                    }
                }
                .accessibilityLabel("Sort")
                .accessibilityIdentifier("sort")
            }
            Button("Sign out", systemImage: "rectangle.portrait.and.arrow.right") { vm.send(.signOut) }
                .accessibilityIdentifier("signOut")
        }
    }

    private var query: Binding<String> {
        Binding(get: { vm.state.query }, set: { vm.send(.search(query: $0)) })
    }

    private var sort: Binding<Core.SortOrder> {
        Binding(get: { vm.state.sort }, set: { vm.send(.sort(order: $0)) })
    }

    private func message(_ text: String) -> some View {
        ScrollView {
            Text(text)
                .padding(24)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func refresh() async {
        vm.send(.refresh)
        // shortcut: polls the state the indicator waits on; use an async send if more screens refresh.
        while vm.state.loading { try? await Task.sleep(for: .milliseconds(100)) }
    }
}
