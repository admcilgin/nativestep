// The text form of a layout and the two checks `nativestep shot` runs on it (COMPONENTS.md §1, PROTOCOL.md §3 `layout`).
// Text only: what an element says, what it is and its state. Colors, fonts and positions stay with the UI review.

export interface Element {
  id?: string;
  kind: string;
  text?: string;
  value?: string;
  enabled: boolean;
  selected?: boolean;
  /** Cut by the screen's edge: the content goes on beyond it. */
  clipped?: boolean;
  frame: number[];
}

/** One target's screen at a test's final state, as the test SDK writes it next to the screenshot. */
export interface Capture {
  target: string;
  node: string;
  actions: { name: string; lentBy?: string }[];
  screen: { width: number; height: number };
  elements: Element[];
}

/** The action an element sends: `signOut`, or `openProduct` for `openProduct:tea`, one of several rows. */
const actionOf = (id: string) => id.split(":")[0];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * One element as one line. An id counts only when it names an action: platforms give their own ids to tab items.
 * A value counts only where it is the control's state: a tab's badge is a value on iOS and not in the tree on Android.
 * A control that sends a lent action is the platform's own (a back button says "Back" or the last screen's title),
 * so its text is left out.
 */
export function line(e: Element, actions: Set<string>, lent: Set<string> = new Set()): string {
  const action = e.id ? actionOf(e.id) : "";
  const value = e.value && (e.kind === "field" || e.kind === "switch") ? clean(e.value) : "";
  return [
    e.kind,
    actions.has(action) || lent.has(action) ? `#${e.id}` : "",
    e.text && !lent.has(action) ? JSON.stringify(clean(e.text)) : "",
    value ? `= ${JSON.stringify(value)}` : "",
    e.enabled ? "" : "(disabled)",
    e.selected ? "(selected)" : "",
  ].filter(Boolean).join(" ");
}

/**
 * The screen as lines. `exempt` actions have no control of their own (`noControl`), so an id naming one is left out.
 * A plain text is split at ", ": Compose merges the texts of a list row into one element, SwiftUI keeps them apart.
 */
export function lines(c: Pick<Capture, "actions" | "elements">, exempt: string[] = []): string[] {
  return entries(c, exempt).map((e) => e.line);
}

interface Entry {
  line: string;
  y: number;
  clipped: boolean;
}

function entries(c: Pick<Capture, "actions" | "elements">, exempt: string[]): Entry[] {
  const own = new Set(c.actions.filter((a) => !a.lentBy && !exempt.includes(a.name)).map((a) => a.name));
  const lent = new Set(c.actions.filter((a) => a.lentBy).map((a) => a.name));
  return c.elements.flatMap((e) =>
    (e.kind === "text" && e.text && !e.id ? e.text.split(", ").map((text) => ({ ...e, text })) : [e]).map((part) => ({
      line: line(part, own, lent),
      y: e.frame[1],
      clipped: e.clipped === true,
    })),
  );
}

/**
 * The node's own actions that no element on screen sends (ARCHITECTURE.md R22). Behavior tests send actions to the
 * node, so they pass on a screen whose button was never wired. Lent actions belong to the platform's own bars.
 */
export function missingControls(c: Capture, exempt: string[] = []): string[] {
  const sent = new Set(c.elements.flatMap((e) => (e.id ? [actionOf(e.id)] : [])));
  return c.actions.filter((a) => !a.lentBy && !exempt.includes(a.name) && !sent.has(a.name)).map((a) => a.name);
}

/** The lines each capture has and the other lacks; where they sit on the screen is not compared. */
export function difference(a: Capture, b: Capture, exempt: string[] = []): { onlyA: string[]; onlyB: string[] } {
  const [all, other] = [entries(a, exempt), entries(b, exempt)];
  const rest = [...other];
  const onlyA = all.filter((e) => {
    const i = rest.findIndex((r) => r.line === e.line);
    if (i >= 0) rest.splice(i, 1);
    return i < 0;
  });
  return { onlyA: withRoom(onlyA, all, other, b), onlyB: withRoom(rest, other, all, a) };
}

/**
 * Leaves out what the other screen had no room for. Screens differ in height, so a list that goes on below the screen
 * ends a row earlier on one platform: a line that is cut here, or that sits below the line the other screen is cut at.
 */
function withRoom(only: Entry[], own: Entry[], other: Entry[], otherCapture: Capture): string[] {
  const lowerHalf = otherCapture.screen.height / 2;
  const cut = Math.min(...other.filter((o) => o.clipped && o.y > lowerHalf).flatMap((o) => own.filter((e) => e.line === o.line).map((e) => e.y)));
  return only.filter((e) => !e.clipped && e.y < cut).map((e) => e.line);
}

/** Every pair of captures, each once. */
const pairs = (captures: Capture[]) => captures.flatMap((a, i) => captures.slice(i + 1).map((b) => [a, b] as const));

/**
 * What is wrong whatever the screens look like: an action no control sends (R22), and targets whose test ended on
 * different screens. Only the project's own screens are held to R22: the template's Sample has test-only actions.
 */
export function unwired(captures: Capture[], exempt: Record<string, string[]> = {}): string[] {
  const missing = captures.filter((c) => c.node in exempt).map((c) => [c, missingControls(c, exempt[c.node])] as const);
  return [
    ...missing.filter(([, m]) => m.length).map(([c, m]) => `${c.target}: no control on ${c.node} sends ${m.join(", ")}`),
    ...pairs(captures).filter(([a, b]) => a.node !== b.node).map(([a, b]) => `${a.target} ends on ${a.node}, ${b.target} on ${b.node}`),
  ];
}

/**
 * The texts, controls and states only one target shows. With one design system on both platforms (`design: shared`)
 * each is a defect; where each platform draws its own look (`native`) it may be the platform's way, and is reviewed.
 */
export function differences(captures: Capture[], exempt: Record<string, string[]> = {}): string[] {
  return pairs(captures).filter(([a, b]) => a.node === b.node).flatMap(([a, b]) => {
    const { onlyA, onlyB } = difference(a, b, exempt[a.node]);
    return [...onlyA.map((l) => `only ${a.target}: ${l}`), ...onlyB.map((l) => `only ${b.target}: ${l}`)];
  });
}

/** Both lists, as lines to print; empty when the screens agree. */
export function findings(captures: Capture[], exempt: Record<string, string[]> = {}): string[] {
  return [...unwired(captures, exempt), ...differences(captures, exempt)];
}
