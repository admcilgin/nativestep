// `nativestep report` (COMPONENTS.md §1): one HTML page of what is done, from the files `status` reads.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { type Args, flag, loadProject, sh } from "./config.ts";
import { statusOf } from "./status.ts";

export function report(args: Args): number {
  const project = loadProject();
  const out = resolve(flag(args, "out") ?? join(project.stateDir, "report.html"));
  mkdirSync(dirname(out), { recursive: true });
  const base = relative(dirname(out), project.root) || ".";
  writeFileSync(out, reportOf(project.root, project.config.app.name, Object.keys(project.config.targets), base));
  console.log(out);
  return 0;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

// shortcut: headings, lists, code and bold only; a table or a link in memory.md comes out as text. Use a Markdown library if that matters.
function md(text: string): string {
  let html = "";
  let list = false;
  for (const line of text.split("\n")) {
    const item = line.match(/^\s*[-*] (.*)$/);
    const head = line.match(/^#{1,4} (.*)$/);
    if (list && !item) html += "</ul>";
    if (item) html += `${list ? "" : "<ul>"}<li>${inline(item[1]!)}</li>`;
    else if (head) html += `<h4>${inline(head[1]!)}</h4>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
    list = Boolean(item);
  }
  return html + (list ? "</ul>" : "");
}

/** The closing commit of each checkpoint, by its message (`catalog cp1: …`, step-feature §7). Empty outside a git repository. */
function commits(root: string): Map<string, { hash: string; at: string }> {
  const found = new Map<string, { hash: string; at: string }>();
  const log = sh("git log --format='%h%x09%ad%x09%s' --date='format:%Y-%m-%d %H:%M'", root);
  if (!log.ok) return found;
  for (const line of log.output.split("\n")) {
    const [hash, at, subject] = line.split("\t");
    const cp = subject?.match(/^([\w-]+) (cp\d+):/);
    if (cp && !found.has(`${cp[1]}/${cp[2]}`)) found.set(`${cp[1]}/${cp[2]}`, { hash: hash!, at: at! });
  }
  return found;
}

const MARK = { pass: "✓", skipped: "–", pending: "…", fail: "✗", unknown: "?" };

export function reportOf(root: string, app: string, targets: string[] | undefined, base: string, now = new Date()): string {
  const s = statusOf(root, app, targets);
  const closed = commits(root);
  const read = (path: string) => (existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : "");
  const tile = (label: string, value: string) => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
  const { screens: sc, features: fe } = s;

  const features = fe.list.map((f) => {
    const cps = f.checkpoints ?? [];
    const done = cps.filter((c) => c.status === "done").length;
    const state = cps.length && done === cps.length ? "done" : cps.some((c) => c.status === "done" || c.status === "in_progress") ? "in progress" : "planned";
    const ac = f.criteria;
    const meta = [
      `${done}/${cps.length} checkpoints`,
      f.dependsOn?.length ? `depends on ${f.dependsOn.map(esc).join(", ")}` : "",
      ac ? `criteria ${ac.total - ac.missing.length}/${ac.total} tested${ac.missing.length ? ` (no test: ${ac.missing.join(" ")})` : ""}` : "",
      existsSync(join(root, "docs/features", `${f.name}.md`)) ? `<a href="${esc(base)}/docs/features/${esc(f.name)}.md">feature doc</a>` : "",
    ].filter(Boolean).join(" · ");
    const rows = cps.map((c) => {
      const gates = ["G0", "G1", "G2", "G3", "G4", "G5"].map((g) => {
        const r = c.gates?.[g];
        return r ? `<span class="g ${r}" title="${g}: ${r}">${g.slice(1)}${MARK[r]}</span>` : "";
      }).join("");
      const commit = closed.get(`${f.name}/${c.id}`);
      return `<tr><td>${esc(c.id)}</td><td>${esc(c.title ?? "")}</td><td class="${esc(c.status ?? "planned")}">${esc((c.status ?? "planned").replace("_", " "))}</td><td class="nw">${gates}</td><td class="nw">${commit ? `${commit.at} <code>${commit.hash}</code>` : ""}</td></tr>`;
    }).join("");
    return `<h3>${esc(f.name)} <small class="${state.replace(" ", "_")}">${state}</small></h3><p class="meta">${meta}</p>` +
      (rows ? `<table><tr><th>Step</th><th>What the user can do</th><th>Status</th><th>Gates</th><th>Closed</th></tr>${rows}</table>` : "");
  }).join("");

  const docs = existsSync(join(root, "docs/features")) ? readdirSync(join(root, "docs/features")).filter((d) => d.endsWith(".md")).sort() : [];
  const docDecisions = docs.flatMap((d) => [...read(`docs/features/${d}`).matchAll(/^\s*(?:[-*] )?Decision:\s*(.+)$/gm)].map(([, text]) => `<li><b>${esc(d.slice(0, -3))}</b> ${inline(text!)}</li>`));
  const memory = read("spec/memory.md");
  const decisions = (memory ? md(memory) : "") + (docDecisions.length ? `<h4>In the feature docs</h4><ul>${docDecisions.join("")}</ul>` : "");

  const tests = Object.entries(s.tests).map(([t, r]) => tile(`tests ${t} · ${r.at}`, `${r.tests - r.failures - r.skipped}/${r.tests}`)).join("");
  const screens = sc.list.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.feature ?? "")}</td><td class="${esc(x.status ?? "pending")}">${esc((x.status ?? "pending").replace("_", " "))}</td></tr>`).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(app)} · nativestep report</title>
<style>
:root{color-scheme:light dark;--fg:#1c1c1e;--mute:#6b6b70;--line:#e3e3e6;--card:#f6f6f7;--ok:#1a7f37;--warn:#9a6700;--bad:#cf222e}
@media(prefers-color-scheme:dark){:root{--fg:#f2f2f3;--mute:#a0a0a6;--line:#38383c;--card:#232326;--ok:#4ac26b;--warn:#d4a72c;--bad:#ff7b72}}
body{font:15px/1.5 system-ui,sans-serif;color:var(--fg);max-width:980px;margin:0 auto;padding:32px 20px}
h1{margin:0}h2{margin:36px 0 8px;border-bottom:1px solid var(--line);padding-bottom:6px}h3{margin:24px 0 2px}h4{margin:16px 0 4px}
.meta,small{color:var(--mute)}small{font-weight:400;font-size:13px}a{color:inherit}
.tiles{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}.tile{background:var(--card);border-radius:10px;padding:10px 14px;min-width:120px}
.tile b{display:block;font-size:22px}.tile span{color:var(--mute);font-size:13px}
table{border-collapse:collapse;width:100%;margin-top:6px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font-weight:500;font-size:13px}code{font-size:13px}.nw{white-space:nowrap}
.g{display:inline-block;margin-right:6px;font-variant-numeric:tabular-nums}
.pass,.done,.migrated{color:var(--ok)}.pending,.in_progress{color:var(--warn)}.fail{color:var(--bad)}.skipped,.unknown,.planned{color:var(--mute)}
</style></head><body>
<h1>${esc(app)}</h1>
<p class="meta">nativestep report · ${now.toISOString().slice(0, 16).replace("T", " ")} UTC</p>
<div class="tiles">${tile("screens done", `${sc.migrated}/${sc.total}`)}${tile("features done", `${fe.done}/${fe.total}`)}${tile("checkpoints done", `${fe.checkpoints.done}/${fe.checkpoints.total}`)}${s.criteria.total ? tile("criteria tested", `${s.criteria.tested}/${s.criteria.total}`) : ""}${tests}</div>
${s.next ? `<h2>Next</h2><p>${esc(s.next.feature)} ${esc(s.next.checkpoint)} (${esc(s.next.status.replace("_", " "))})${s.next.title ? `: ${esc(s.next.title)}` : ""}</p>` : ""}
${s.attention.length || s.criteria.missing.length ? `<h2>Attention</h2><ul>${[...s.attention.map((a) => `gate without a pass: ${a}`), ...s.criteria.missing.map((m) => `criteria without a test: ${m}`)].map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
<h2>Features and steps</h2>${features || '<p class="meta">No features planned yet.</p>'}
${decisions ? `<h2>Decisions</h2>${decisions}` : ""}
${screens ? `<h2>Screens</h2><table><tr><th>Screen</th><th>Feature</th><th>Status</th></tr>${screens}</table>` : ""}
</body></html>
`;
}
