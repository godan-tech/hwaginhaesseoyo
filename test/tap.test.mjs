// node --test  진짜로 두드리기: 가짜 센서 값으로 똑똑만 열리고, 한 번·걷기·흔들기·들기·내려놓기는 안 열리는지, 센서를 언제 켜고 끄는지.
import test from "node:test";
import assert from "node:assert/strict";
import { RULE, canHear, ear, fresh, listen, mute } from "../app/knock.mjs";

// 되풀이해도 같은 난수
const rng = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const G = 9.81, tilt = (deg) => [0, G * Math.sin(deg * Math.PI / 180), G * Math.cos(deg * Math.PI / 180)], ease = (u) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };
// 두드림: 몇 밀리초 만에 솟고, 손에 들었으면 80~90밀리초쯤에 반대로 되튄다
const knock = (at, p, recoil = 0) => (t) => { const u = t - at; if (u < 0) return [0, 0, 0]; const v = -p * Math.exp(-u / 14) + recoil * p * Math.exp(-(((u - 85) / 28) ** 2)); return [v * .15, v * .2, v]; };
// parts를 더한 움직임을 hz로 잰다. 크롬은 0.1 단위로 반올림해서 준다.
function feel(parts, { ms = 3000, hz = 60, noise = .03, seed = 1, deg = () => 0 } = {}) {
  const r = rng(seed), out = [], n = () => (r() + r() + r() - 1.5) * 2 * noise, shift = r() * 1000 / hz;
  for (let t = shift; t < ms; t += 1000 / hz) { const v = tilt(deg(t)); for (const p of parts) p(t).forEach((x, i) => { v[i] += x; }); const [x, y, z] = v.map((x) => Math.round((x + n()) * 10) / 10); out.push({ t, x, y, z }); }
  return out;
}
function hear(samples, touches = []) { let st = fresh(); const said = [], q = [...touches]; for (const s of samples) { while (q.length && q[0] <= s.t) st = mute(st, q.shift()); const [n, w] = listen(st, s); st = n; if (w) said.push(w); } return said; }
const opens = (s) => hear(s).includes("two");
const RUNS = Array.from({ length: 20 }, (_, i) => i + 1), HZ = [50, 60, 100];
const each = (f) => { let n = 0; for (const hz of HZ) for (const seed of RUNS) { f({ hz, seed }); n++; } assert.equal(n, HZ.length * RUNS.length); };
const desk = { noise: .03 }, hand = { noise: .22, deg: (t) => 42 + 1.2 * Math.sin(t / 420) };

test("책상에 둔 채 똑똑 두드리면 열린다", () => { for (const gap of [180, 250, 400, 600]) each((o) => assert.deepEqual(hear(feel([knock(1000, 6), knock(1000 + gap, 5)], { ...desk, ...o })), ["one", "two"], `${gap} ${JSON.stringify(o)}`)); });
// 센서는 1초에 50~60번만 재서, 아주 빠른 두드림은 꼭대기를 놓칠 때가 있다. 열에 아홉은 들어야 한다.
test("아주 빠르게 똑똑 두드려도 열에 아홉은 열린다", () => { let n = 0; each((o) => { n += opens(feel([knock(1000, 6), knock(1120, 5)], { ...desk, ...o })); }); assert.ok(n >= HZ.length * RUNS.length * .9, `${n}`); });
test("손에 든 채 똑똑 두드리면 열린다", () => { for (const gap of [160, 250, 400, 600]) each((o) => assert.ok(opens(feel([knock(1000, 11, .22), knock(1000 + gap, 9, .22)], { ...hand, ...o })), `${gap} ${JSON.stringify(o)}`)); });
test("한 번만 두드리면 한 번으로 세고, 0.7초가 지나면 처음으로 돌아간다", () => { each((o) => { assert.deepEqual(hear(feel([knock(1000, 7)], { ...desk, ...o })), ["one", "late"]); assert.deepEqual(hear(feel([knock(1000, 11, .22)], { ...hand, ...o })), ["one", "late"]); }); });
test("너무 띄엄띄엄 두드리면 열리지 않는다", () => { each((o) => assert.ok(!opens(feel([knock(900, 7), knock(1900, 7)], { ...desk, ...o })))); });
test("걷는 동안에는 열리지 않는다", () => {
  for (const pace of [480, 540, 620]) for (const hard of [2, 4, 7]) each((o) => { const step = (t) => { const u = (t % pace) - 90, v = hard * Math.exp(-((u / 38) ** 2)) + 1.3 * Math.sin(2 * Math.PI * t / pace); return [.6 * Math.sin(Math.PI * t / pace), v * .5, v * .8]; }; assert.deepEqual(hear(feel([step], { ...hand, ms: 6000, ...o })), [], `${pace} ${hard}`); });
});
test("가만히 있다가 흔들어도 열리지 않는다", () => { for (const f of [2.5, 4, 5.5]) for (const amp of [6, 14, 25]) each((o) => assert.ok(!opens(feel([(t) => { const v = t < 1000 || t > 2200 ? 0 : amp * Math.sin(2 * Math.PI * f * (t - 1000) / 1000); return [v, v * .3, 0]; }], { ...hand, ...o })), `${f} ${amp}`)); });
test("책상에서 들어 올려도 열리지 않는다", () => { for (const len of [250, 450, 800]) each((o) => { const lift = (t) => { const u = (t - 1000) / len; return u < 0 || u > 1 ? [0, 0, 0] : [0, 0, 4 * Math.sin(2 * Math.PI * u)]; }; assert.ok(!opens(feel([lift, knock(1000, 1.5)], { ...o, noise: .15, deg: (t) => 45 * ease((t - 1000) / len) })), `${len}`); }); });
test("책상에 내려놓아도 열리지 않는다. 한쪽 끝이 먼저 닿고 털썩 눕는 것까지", () => {
  for (const len of [300, 500, 800]) for (const second of [0, 70, 110, 160]) each((o) => { const down = (t) => { const u = (t - (1400 - len)) / len; return u < 0 || u > 1 ? [0, 0, 0] : [0, 0, -2 * Math.sin(2 * Math.PI * u)]; }; const parts = [down, knock(1400, 12), ...(second ? [knock(1400 + second, 9)] : [])]; assert.ok(!opens(feel(parts, { ...o, noise: .15, deg: (t) => 40 * (1 - ease((t - (1400 - len)) / (len + second))) })), `${len} ${second}`); });
});
test("화면을 손가락으로 누른 충격은 세지 않는다", () => {
  each((o) => { assert.deepEqual(hear(feel([knock(1000, 5), knock(1090, 3)], { ...hand, ...o }), [1040, 1110]), []); assert.deepEqual(hear(feel([knock(1000, 5), knock(1250, 5)], { ...hand, ...o }), [1030, 1100, 1280, 1350]), []); });
  each((o) => assert.ok(hear(feel([knock(1000, 5), knock(2000, 7), knock(2250, 7)], { ...desk, ...o }), [1040, 1110]).includes("two"), "누른 뒤에 다시 두드리면 듣는다"));
});
test("빈 값, 거꾸로 온 시각은 버리고, 값은 1.2초어치만 들고 있는다", () => {
  let st = fresh(); for (const s of [{ t: 1, x: null, y: 0, z: 0 }, { t: NaN, x: 0, y: 0, z: 0 }]) { const [n, w] = listen(st, s); assert.equal(n, st); assert.equal(w, null); }
  for (const s of feel([], { ms: 5000 })) [st] = listen(st, s); assert.ok(st.buf.length <= 74 && st.buf[0].t > 5000 - 1250); const last = st.buf.at(-1); assert.equal(listen(st, { ...last })[0], st);
});

// 가짜 브라우저로 켜고 끄기를 본다
function fake({ ask, coarse = true, secure = true, motion = true } = {}) {
  const on = new Set(), timers = new Map(); let id = 0, asked = 0;
  class DeviceMotionEvent {} if (ask) DeviceMotionEvent.requestPermission = () => { asked++; return ask(); };
  return { w: { isSecureContext: secure, ...(motion ? { DeviceMotionEvent } : {}), matchMedia: () => ({ matches: coarse }), addEventListener: (k, f) => on.add(f), removeEventListener: (k, f) => on.delete(f), setTimeout: (f) => (timers.set(++id, f), id), clearTimeout: (i) => timers.delete(i) }, on, asked: () => asked, tick: () => { for (const f of [...timers.values()]) f(); }, send: (list) => { for (const s of list) for (const f of [...on]) f({ timeStamp: s.t, accelerationIncludingGravity: { x: s.x, y: s.y, z: s.z } }); } };
}
test("손 기기에서만 단추를 보인다", () => { assert.ok(canHear(fake().w)); for (const o of [{ coarse: false }, { secure: false }, { motion: false }]) assert.ok(!canHear(fake(o).w)); });
test("누르기 전에는 센서도 허락도 건드리지 않고, 누르면 켜고, 끄면 듣지 않는다", async () => {
  const f = fake({ ask: async () => "granted" }), said = [], e = ear((x) => said.push(x), f.w); assert.equal(f.on.size + f.asked(), 0);
  await e.start(0); assert.equal(f.asked(), 1); assert.equal(f.on.size, 1); assert.ok(e.on); f.send(feel([knock(1000, 7), knock(1250, 7)])); assert.deepEqual(said, ["on", "one", "two"]);
  e.off(); e.off(); assert.equal(f.on.size, 0); assert.ok(!e.on); assert.deepEqual(said, ["on", "one", "two", "off"]);
});
test("거절하거나 물을 수 없으면 켜지 않고, 값이 안 오면 끄고 알린다", async () => {
  for (const ask of [async () => "denied", async () => { throw new Error("막힘"); }]) { const f = fake({ ask }), said = [], e = ear((x) => said.push(x), f.w); await e.start(0); assert.deepEqual(said, ["no"]); assert.equal(f.on.size, 0); }
  const f = fake(), said = [], e = ear((x) => said.push(x), f.w); await e.start(0); for (const g of f.on) g({ timeStamp: 5, accelerationIncludingGravity: { x: null, y: null, z: null }, acceleration: null }); f.tick(); assert.deepEqual(said, ["on", "none"]); assert.equal(f.on.size, 0);
});
test("허락 창이 떠 있는 동안 화면을 떠났으면 나중에 허락해도 켜지 않는다", async () => { let yes; const f = fake({ ask: () => new Promise((r) => { yes = r; }) }), e = ear(() => {}, f.w), p = e.start(0); e.off(); yes("granted"); await p; assert.equal(f.on.size, 0); assert.ok(!e.on); });
test("센서가 먼저 센 두드림이 화면에도 닿았으면 같은 것으로 본다", async () => { const f = fake(), e = ear(() => {}, f.w); await e.start(0); f.send(feel([knock(1000, 7)], { ms: 1300 })); assert.ok(e.same(1040)); assert.ok(!e.same(1200)); assert.equal(RULE.gap[0], 80); });
