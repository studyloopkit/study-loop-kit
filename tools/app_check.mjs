// Study Loop Kit — the app's own item checks, for `python3 slk.py check` (no npm packages, Node 18+).
//
//   node tools/app_check.mjs [app_dir] < lesson text      prints {"ok": true, "rejected": [{id, index, type, errors}]}
//
// The Python loader (tools/slk_lesson.py) runs the schemas and the declared checks of component.json. Finer problems
// come from each component's sample.js (a do_the_verb verb the app does not know, a transform base that is already its
// result, a number_line step that does not divide the range…), and only the app's loader sees them (SLK.kit.check). This
// script loads the app exactly as the browser does (app/core/*.js, then app/components.js) and runs that loader on the
// same text, so `slk.py check` says OK only for items the child's app will really show. Nothing is written.
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.resolve(process.argv[2] || path.join(ROOT, "app"));
const BASE = ["slk.js", "schema.js", "lesson.js", "evidence.js"];

function load() {
  const ctx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const core = path.join(APP, "core");
  BASE.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !BASE.includes(f)).sort())
    .forEach((f) => run(path.join(core, f)));
  run(path.join(APP, "components.js"));
  return ctx.SLK;
}

let text = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => { text += d; });
process.stdin.on("end", () => {
  try {
    const SLK = load();
    const r = SLK.lesson.load(text, SLK.specs, { check: SLK.kit.check });
    const rejected = (r.rejected || []).map((x) => ({ id: x.id, index: x.index, type: x.type || null,
      errors: (x.errors || []).filter((e) => e.rule === "component") })).filter((x) => x.errors.length);
    process.stdout.write(JSON.stringify({ ok: true, rejected }));
  } catch (e) {
    process.stdout.write(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  }
});
