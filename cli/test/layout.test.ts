import { expect, test } from "bun:test";
import { type Capture, difference, differences, type Element, findings, lines, missingControls, unwired } from "../src/layout.ts";

const el = (kind: string, text: string, more: Partial<Element> = {}): Element => ({ kind, text, enabled: true, frame: [0, 0, 10, 10], ...more });

const capture = (target: string, elements: Element[], actions = ["signOut", "openProduct", "refresh"]): Capture => ({
  target,
  node: "ProductList",
  actions: [...actions.map((name) => ({ name })), { name: "selectTab", lentBy: "Tabs" }],
  screen: { width: 400, height: 900 },
  elements,
});

const ios = capture("ios", [
  el("button", "Tea, $4.50", { id: "openProduct:tea" }),
  el("button", "Sign out", { id: "signOut" }),
  el("text", "Products"),
  el("button", "Products", { id: "storefront", selected: true }),
]);

const android = capture("android", [
  el("text", "Products"),
  el("button", "Sign out", { id: "signOut" }),
  el("button", "Tea, $4.50", { id: "openProduct:tea" }),
  el("button", "Products", { selected: true }),
]);

test("a line says what an element is, what it says and its state, and keeps only the ids that name an action", () => {
  expect(lines(ios)).toEqual(['button #openProduct:tea "Tea, $4.50"', 'button #signOut "Sign out"', 'text "Products"', 'button "Products" (selected)']);
  expect(lines(capture("ios", [el("field", "Email", { value: "ada@example.com" }), el("field", "Search", { value: " " }), el("button", "Basket", { value: "3 items", enabled: false })]))).toEqual([
    'field "Email" = "ada@example.com"',
    'field "Search"',
    'button "Basket" (disabled)',
  ]);
});

test("a control that sends a lent action is compared by its id, not by what the platform calls it", () => {
  const actions = [{ name: "goBack", lentBy: "Stack" }];
  expect(lines({ actions, elements: [el("button", "Products", { id: "goBack" })] })).toEqual(["button #goBack"]);
  expect(lines({ actions, elements: [el("button", "Back", { id: "goBack" })] })).toEqual(["button #goBack"]);
});

test("the same screen in another order, and with the platform's own ids, has no findings", () => {
  expect(findings([ios, android], { ProductList: ["refresh"] })).toEqual([]);
});

test("a list that goes on below the screen may end a row earlier on one platform", () => {
  const row = (text: string, y: number, clipped = false) => ({ ...el("button", text), frame: [0, y, 100, 60], ...(clipped ? { clipped } : {}) });
  const short = capture("ios", [row("One", 700), row("Two", 760, true)]);
  // Android's screen is taller: Two fits, Three is cut, and a footer below it shows.
  const tall = capture("android", [row("One", 700), row("Two", 760), row("Three", 820, true), row("Footer", 880)]);
  expect(findings([short, tall])).toEqual([]);
  // A line above the cut that one platform lacks is still a finding.
  const missing = capture("android", [row("One", 700), row("Extra", 730), row("Two", 760)]);
  expect(findings([short, missing])).toEqual(['only android: button "Extra"']);
});

test("an unwired action and a difference are told apart: only the first fails where each platform draws its own look", () => {
  const renamed = capture("android", android.elements.map((e) => (e.id === "signOut" ? { ...e, text: "Log out" } : e)));
  expect(unwired([ios, renamed], { ProductList: [] })).toEqual([
    "ios: no control on ProductList sends refresh",
    "android: no control on ProductList sends refresh",
  ]);
  expect(differences([ios, renamed], { ProductList: [] })).toEqual([
    'only ios: button #signOut "Sign out"',
    'only android: button #signOut "Log out"',
  ]);
});

test("a node that is not one of the project's screens is compared, but not checked for controls", () => {
  expect(findings([ios, android])).toEqual([]);
  expect(findings([ios, android], { ProductList: [] })).toEqual([
    "ios: no control on ProductList sends refresh",
    "android: no control on ProductList sends refresh",
  ]);
});

test("an action no element sends is a finding, unless it is lent or listed as noControl", () => {
  expect(missingControls(ios)).toEqual(["refresh"]);
  expect(missingControls(ios, ["refresh"])).toEqual([]);
  const unwired = capture("android", android.elements.map((e) => (e.id === "signOut" ? { ...e, id: undefined } : e)));
  expect(findings([ios, unwired], { ProductList: ["refresh"] })).toEqual([
    "android: no control on ProductList sends signOut",
    'only ios: button #signOut "Sign out"',
    'only android: button "Sign out"',
  ]);
});

test("a text, a state or an element that one target lacks is a finding", () => {
  const changed = capture("android", [
    el("text", "Products"),
    el("button", "Log out", { id: "signOut" }),
    el("button", "Tea, $4.50", { id: "openProduct:tea", enabled: false }),
  ]);
  expect(difference(ios, changed)).toEqual({
    onlyA: ['button #openProduct:tea "Tea, $4.50"', 'button #signOut "Sign out"', 'button "Products" (selected)'],
    onlyB: ['button #signOut "Log out"', 'button #openProduct:tea "Tea, $4.50" (disabled)'],
  });
});

test("a row's texts merged into one element on one platform equal the separate texts on the other", () => {
  const separate = capture("ios", [el("text", "Tea"), el("text", "3 × $4.50")], []);
  const merged = capture("android", [el("text", "Tea, 3 × $4.50")], []);
  expect(findings([separate, merged])).toEqual([]);
});

test("the same line twice on one target and once on the other is a finding", () => {
  const twice = capture("ios", [el("text", "Tea"), el("text", "Tea")], []);
  const once = capture("android", [el("text", "Tea")], []);
  expect(findings([twice, once])).toEqual(['only ios: text "Tea"']);
});

test("targets that end on different screens are not compared line by line", () => {
  const other = { ...android, node: "Login" };
  expect(findings([ios, other], { ProductList: ["refresh"], Login: ["signOut", "openProduct", "refresh"] })).toEqual(["ios ends on ProductList, android on Login"]);
});
