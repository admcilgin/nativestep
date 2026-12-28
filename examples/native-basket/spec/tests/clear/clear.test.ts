// clear cp1: empty the basket with one control (docs/features/clear.md). No reference: the doc is the spec.
// Criterion 5 (no server call) holds because no fixture serves a call for it: one would fail as fixture_missing.
import { expect, test } from "bun:test";
import { session, type App } from "@nativestep/test";

const shop = ["auth/user", "catalog/products", "catalog/details"];

/** Signs in, adds tea twice and mug once from their details, and opens the basket. */
async function filledBasket(app: App) {
  await app.precondition("Login");
  await app.do("signIn", { email: "ada@example.com", password: "secret" });
  await app.precondition("ProductList", (s) => s.loading === false);
  for (const [id, times] of [["tea", 2], ["mug", 1]] as const) {
    await app.do("openProduct", { id });
    await app.precondition("ProductDetail", (s) => s.id === id && s.loading === false);
    for (let i = 0; i < times; i++) await app.do("addToBasket");
    await app.do("goBack");
  }
  await app.do("selectTab", { tab: "basket" });
  return app.precondition("Basket", (s) => s.count === 3);
}

test("AC4: while an order is being placed, clearing is not offered", async () => {
  const app = await session({ fixtures: [...shop, "basket/slow-order"] });
  await filledBasket(app);
  await app.do("placeOrder", undefined, (s) => s.placing === true);
  await app.unavailable("clear");
});

test("AC3: clearing removes the error of a failed order", async () => {
  const app = await session({ fixtures: [...shop, "basket/out-of-stock"] });
  await filledBasket(app);
  expect((await app.do("placeOrder")).error).toEqual({ code: "out_of_stock" });
  expect((await app.do("clear")).error).toBeUndefined();
});

test("AC2: an empty basket does not offer clearing", async () => {
  const app = await session({ fixtures: shop });
  await app.precondition("Login");
  await app.do("signIn", { email: "ada@example.com", password: "secret" });
  await app.do("selectTab", { tab: "basket" });
  await app.precondition("Basket", (s) => s.count === 0);
  await app.unavailable("clear");
});

test("a filled basket offers clearing", async () => {
  const app = await session({ fixtures: shop });
  await filledBasket(app);
  expect(app.node.actions.map((a) => a.name)).toContain("clear");
});

test("AC1, AC5: clearing removes every line; the count and the total are zero", async () => {
  const app = await session({ fixtures: shop });
  await filledBasket(app);
  const s = await app.do("clear");
  expect(s).toEqual(expect.objectContaining({ lines: [], count: 0, totalCents: 0, placing: false }));
  await app.unavailable("clear");
});
