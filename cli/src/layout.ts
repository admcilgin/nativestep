// The text form of a layout and the two checks `nativestep shot` runs on it (COMPONENTS.md §1, PROTOCOL.md §3 `layout`).
// Text only: what an element says, what it is and its state. Colors, fonts and positions stay with the UI review.

export interface Element {
  id?: string;
  kind: string;
  text?: string;
  value?: string;
  enabled: boolean;
  selected?: boolean;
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
  const own = new Set(c.actions.filter((a) => !a.lentBy && !exempt.includes(a.name)).map((a) => a.name));
  const lent = new Set(c.actions.filter((a) => a.lentBy).map((a) => a.name));
  return c.elements.flatMap((e) =>
    e.kind === "text" && e.text && !e.id ? e.text.split(", ").map((text) => line({ ...e, text }, own, lent)) : [line(e, own, lent)],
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
  const rest = lines(b, exempt);
  const onlyA = lines(a, exempt).filter((l) => {
    const i = rest.indexOf(l);
    if (i >= 0) rest.splice(i, 1);
    return i < 0;
  });
  return { onlyA, onlyB: rest };
}

/** The findings of one set of captures, as lines to print; empty when the screens agree. */
export function findings(captures: Capture[], exempt: Record<string, string[]> = {}): string[] {
  const out: string[] = [];
  for (const c of captures) {
    // Only the project's own screens are held to R22: the template's Sample has test-only actions.
    if (!(c.node in exempt)) continue;
    const missing = missingControls(c, exempt[c.node]);
    if (missing.length) out.push(`${c.target}: no control on ${c.node} sends ${missing.join(", ")}`);
  }
  for (let i = 0; i < captures.length; i++) {
    for (let j = i + 1; j < captures.length; j++) {
      const [a, b] = [captures[i], captures[j]];
      if (a.node !== b.node) {
        out.push(`${a.target} ends on ${a.node}, ${b.target} on ${b.node}`);
        continue;
      }
      const { onlyA, onlyB } = difference(a, b, exempt[a.node]);
      for (const l of onlyA) out.push(`only ${a.target}: ${l}`);
      for (const l of onlyB) out.push(`only ${b.target}: ${l}`);
    }
  }
  return out;
}
