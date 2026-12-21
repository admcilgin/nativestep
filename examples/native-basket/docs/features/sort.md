# Sort products

Added after the migration (2026-12-21). There is no reference app for this feature: this document and its acceptance criteria are the source of behavior.

## Why

Shoppers on a budget want the cheapest products first; others want to see the best ones, which here means the most expensive.

## What the user sees

- A sort control next to the search field, with three choices: "Catalog order" (the default), "Price: low to high" and "Price: high to low". It is there whenever the search field is.
- The products shown, after the search, appear in the chosen order.

## Acceptance criteria

1. The list starts in catalog order.
2. "Price: low to high" shows the cheapest product first. Products with the same price keep their catalog order.
3. "Price: high to low" shows the most expensive product first. Products with the same price keep their catalog order.
4. The order applies to the search results, and the search applies in the chosen order.
5. Choosing "Catalog order" again shows the catalog order.
6. The order is kept when the user opens a product and comes back, and after a refresh, which applies it to the new list.
7. Sorting is not offered during the first load.
8. Sorting is local: it makes no server call.

## Out of scope

Sorting by name, remembering the order between sessions, server-side sorting.
