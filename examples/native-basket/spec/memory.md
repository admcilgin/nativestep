# Memory

Engineer feedback and project decisions that depart from the defaults (ARCHITECTURE.md §9). One entry per decision, newest last.

## 2026-11-20 · Feature cut (step-plan, draft)

- `foundation` holds the shell and the signed-in session (`App` switches between Login and the tabs on it), so `catalog`'s sign-out needs only `foundation`, not `auth`.
- `basket` owns the basket store, Basket and OrderPlaced. It depends on `catalog` because the only way into the basket is ProductDetail's `addToBasket`, which its first checkpoint adds.
- `auth` and `catalog` depend only on `foundation` and can be built in parallel.
- Not yet reviewed by the engineer.

## 2026-11-20 · Login after sign-in (step-feature, foundation cp1, G4 note)

- iOS sets `AppCore.login` to nil after sign-in. Android keeps one `LoginNode` for the life of `AppCore`.
- Sign-out (catalog cp4) must give both platforms a fresh `LoginViewModel`. Its tests check that the form is empty and shows no error after sign-out.
- Resolved in catalog cp4 (2026-11-20): `signOut` builds a fresh `LoginViewModel` on both platforms; tested in `catalog/sign-out.test.ts`.
- ProductDetail stays `in_progress` after catalog is done: its `addToBasket` comes with basket cp1.

## 2026-11-20 · Basket across sign-out (step-feature, basket cp1)

- At first the basket survived sign-out on both platforms, as on the reference.
- Engineer, 2026-12-07: clear it, so the next user does not see it. `AppCore.signOut` builds a new `BasketViewModel` on both platforms; `catalog/sign-out.test.ts` covers it and fails on the reference by design.

## 2026-11-20 · Order error after the lines change (step-feature, basket cp4)

- At first a failed order's error stayed on the Basket after the lines change, as on the reference.
  - Emptying the basket hides it.
  - Adding a product shows it again.
  - Placing again keeps it until the answer (still true).
- Engineer, 2026-12-07: clear it when the lines change. Both platforms keep the error in `state` only and clear it on `add`, `addOne` and `removeOne`; the last test in `basket/checkout-errors.test.ts` covers it and fails on the reference by design.

## 2026-11-20 · Features after the migration (step-feature, search cp1)

- Product documents for new features live in `docs/features/<feature>.md`. Their acceptance criteria are the reference, and tests run on `ios,android` only.
- `docs/features/search.md` was written in autonomous mode. The engineer approved the doc and its tests on 2026-12-07 (G0).
- The `flutter` target is still in `nativestep.json`. COMPONENTS.md says to remove it when the migration is done. That is the engineer's call, because the reference app is still useful for comparing older screens.

## 2026-11-20 · Reopening a product that failed to load (step-fix)

- The reference keeps a failed product load for the session: the page says "Try again", but nothing can.
- Native reopening a product whose load failed now loads it again on both platforms. Pages that loaded are still cached.
- `catalog/product-detail-retry.test.ts` covers this and fails on the reference by design.
- Engineer, 2026-12-07: keep it. No Retry button.

## 2026-12-07 · Second G4 review fixes

- Sign-out now calls `AuthService.signOut()`; the real service clears the bearer token (the reference drops it when auth state is null). The fixture service has nothing to serve, so behavior tests cannot see it.
- Real services share one HTTP client built by the app's entry point, not a singleton (R4).
- Search matches by lowercasing name and text and comparing them literally on both platforms (R12): ß is not SS, a decomposed é is not é.
- `ProductList.state.listShown` is new in the protocol state; the Flutter binding does not send it, and no test reads it.
