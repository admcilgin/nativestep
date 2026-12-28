# Clear the basket

Added after the migration (2026-12-28). There is no reference app for this feature: this document and its acceptance criteria are the source of behavior.

## Why

A shopper who changed their mind removes the lines one tap at a time today. One control should empty the basket.

## What the user sees

- A "Clear basket" button under the total, below "Place order". It is there whenever the basket has lines.
- After a tap the basket is empty: "Your basket is empty.", no total, and the tab's count is gone.

## Acceptance criteria

1. Clearing removes every line; the count and the total are zero.
2. An empty basket does not offer clearing.
3. Clearing removes the error of a failed order.
4. While an order is being placed, clearing is not offered.
5. Clearing is local: it makes no server call.

## Out of scope

Asking for confirmation, undo, clearing from another screen.
