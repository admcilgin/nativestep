// sort cp1: sort the product list by price (docs/features/sort.md). No reference: the doc is the spec.
// Criterion 8 (no server call) holds because the fixtures serve `list` once: a second call would fail as fixture_missing.
import { expect, test } from "bun:test";
import { session, type App } from "@nativestep/test";

async function list(app: App) {
  await app.precondition("Login");
  await app.do("signIn", { email: "ada@example.com", password: "secret" });
  return app.precondition("ProductList", (s) => s.loading === false);
}

const ids = (items: { id: string }[]) => items.map((p) => p.id);
const fixtures = ["auth/user", "sort/catalog"];

test("AC1: the list starts in catalog order", async () => {
  const app = await session({ fixtures });
  const s = await list(app);
  expect(s.sort).toBe("catalog");
  expect(ids(s.results)).toEqual(["mug", "tea", "pot", "cup", "green"]);
  const sort = app.node.actions.find((a) => a.name === "sort");
  expect(sort?.input).toEqual(
    expect.objectContaining({
      properties: { order: expect.objectContaining({ enum: ["catalog", "priceLowHigh", "priceHighLow"] }) },
    }),
  );
});

test("AC2: low to high shows the cheapest first, ties in catalog order", async () => {
  const app = await session({ fixtures });
  await list(app);
  const s = await app.do("sort", { order: "priceLowHigh" });
  expect(s.sort).toBe("priceLowHigh");
  expect(ids(s.results)).toEqual(["tea", "cup", "green", "mug", "pot"]);
  expect(ids(s.products)).toEqual(["mug", "tea", "pot", "cup", "green"]);
});

test("AC3: high to low shows the most expensive first, ties in catalog order", async () => {
  const app = await session({ fixtures });
  await list(app);
  const s = await app.do("sort", { order: "priceHighLow" });
  expect(ids(s.results)).toEqual(["pot", "mug", "green", "tea", "cup"]);
});

test("AC4: the order applies to the search results", async () => {
  const app = await session({ fixtures });
  await list(app);
  await app.do("search", { query: "tea" });
  expect(ids((await app.do("sort", { order: "priceHighLow" })).results)).toEqual(["pot", "green", "tea", "cup"]);
  expect(ids((await app.do("search", { query: "tea c" })).results)).toEqual(["cup"]);
  const s = await app.do("search", { query: "" });
  expect(ids(s.results)).toEqual(["pot", "mug", "green", "tea", "cup"]);
  const open = app.node.actions.find((a) => a.name === "openProduct");
  expect(open?.input).toEqual(
    expect.objectContaining({ properties: { id: expect.objectContaining({ enum: ["pot", "mug", "green", "tea", "cup"] }) } }),
  );
});

test("AC5: choosing catalog order again shows the catalog order", async () => {
  const app = await session({ fixtures });
  await list(app);
  await app.do("sort", { order: "priceLowHigh" });
  const s = await app.do("sort", { order: "catalog" });
  expect(s.sort).toBe("catalog");
  expect(ids(s.results)).toEqual(["mug", "tea", "pot", "cup", "green"]);
});

test("AC6: the order is kept after opening a product and coming back", async () => {
  const app = await session({ fixtures });
  await list(app);
  await app.do("sort", { order: "priceLowHigh" });
  await app.do("openProduct", { id: "tea" });
  const s = await app.do("goBack");
  expect(s.sort).toBe("priceLowHigh");
  expect(ids(s.results)).toEqual(["tea", "cup", "green", "mug", "pot"]);
});

test("AC6: a refresh keeps the order and applies it to the new list", async () => {
  const app = await session({ fixtures: ["auth/user", "catalog/restocked"] });
  await list(app);
  expect(ids((await app.do("sort", { order: "priceHighLow" })).results)).toEqual(["mug", "tea"]);
  const s = await app.do("refresh", undefined, (s) => s.loading === false && s.products.length === 3);
  expect(s.sort).toBe("priceHighLow");
  expect(ids(s.results)).toEqual(["pot", "mug", "tea"]);
});

test("AC7: sorting is not offered during the first load", async () => {
  const app = await session({ fixtures: ["auth/user", "catalog/slow-products"] });
  await app.precondition("Login");
  await app.do("signIn", { email: "ada@example.com", password: "secret" }, (s) => s.loading === true);
  await app.unavailable("sort");
});
