// The app's own sounds (app/ui/sounds.js): on by default, one switch, silent without Web Audio.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function load(withAudio) {
  const mem = {};
  const notes = [];
  const ctx = {
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    Date
  };
  if (withAudio) {
    ctx.AudioContext = function () {
      this.currentTime = 0; this.state = "running"; this.destination = {};
      this.createOscillator = () => ({ type: "", frequency: { setValueAtTime: (f) => notes.push(f) }, connect() {}, start() {}, stop() {} });
      this.createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} });
    };
  }
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app/ui/sounds.js"), "utf8"), ctx, { filename: "sounds.js" });
  return { S: ctx.SLK.sounds, mem, notes };
}

test("sounds: on by default; the switch is kept on this device; off means silent", () => {
  const { S, mem, notes } = load(true);
  assert.equal(S.on(), true);
  assert.equal(S.play("right"), true);
  assert.ok(notes.length >= 2, "a chime has two notes");
  S.set(false);
  assert.equal(mem["slk.ui.sounds"], "off");
  assert.equal(S.on(), false);
  const before = notes.length;
  assert.equal(S.play("wrong"), false);
  assert.equal(notes.length, before, "nothing plays when off");
  S.set(true);
  assert.equal("slk.ui.sounds" in mem, false);
  assert.equal(S.play("done"), true);
});

test("sounds: every named sound plays; unknown names and pages without Web Audio stay silent", () => {
  const { S } = load(true);
  for (const n of ["tap", "right", "part", "wrong", "done"]) assert.ok(S.names.includes(n), n);
  assert.equal(S.play("buzzer"), false);
  assert.equal(load(false).S.play("right"), false);
});

test("sounds: the play shell uses them and the app loads them before it", () => {
  const html = fs.readFileSync(path.join(ROOT, "app/index.html"), "utf8");
  assert.ok(html.indexOf("ui/sounds.js") > 0 && html.indexOf("ui/sounds.js") < html.indexOf("ui/play.js"));
  const play = fs.readFileSync(path.join(ROOT, "app/ui/play.js"), "utf8");
  for (const n of ['"tap"', '"done"', '"right"', '"wrong"']) assert.ok(play.includes(n), n);
});
