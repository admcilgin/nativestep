# Search products

Added after the migration (2026-11-20). There is no reference app for this feature: this document and its acceptance criteria are the source of behavior.

## Why

The catalog will grow past one screen. Shoppers who know what they want should find it by typing part of its name.

## What the user sees

- A search field above the product list, with the placeholder "Search products". It is there whenever the list is shown, also while it refreshes, and not during the first load or on the error screen.
- As the user types, the list shows only the matching products, in catalog order.
- When nothing matches, the list area shows: No products match "<text>". The text is the search, trimmed.
- Clearing the field shows every product again.

## Acceptance criteria

1. A product matches when its name contains the search text, ignoring case and the spaces around the text.
2. An empty search, or one of only spaces, shows every product.
3. Only the products shown can be opened.
4. With no match, there is no product to open; refreshing is still possible.
5. The search is kept when the user opens a product and comes back.
6. A refresh keeps the search and applies it to the new list.
7. Search is not offered during the first load.
8. Searching is local: it makes no server call.

## Out of scope

Searching descriptions, server-side search, search history.
