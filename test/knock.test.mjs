// node --test  똑똑: 두 번에 열리는지, 답이 가려지지 않는지, 한 번 연 답장은 바로 보이는지, 첫 HTML의 글이 그대로인지.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ANSWERS, RAPS, TIMES, answer, demoShop, doorFoot, doorHead, doorScript, rapWord, recall, signHeard, signLine, slip, start, timeWord, unseal } from "../app/view.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), read = (p) => readFileSync(root + p, "utf8"), built = existsSync(`${root}site/a`);
const demo = JSON.parse(read("data/demo.json")), KEY = "/a/1900-o/#335.991229.m12291410.2200.00";

// 답장 쪽에 넣는 스크립트를 가짜 화면에서 돌린다
function run({ hash = "#335.991229.m12291410.2200.00", calm = false, saved = [], blocked = false, door } = {}) {
  const added = [], timers = [], stage = { className: "stage s-yes", dataset: {}, querySelector: () => ({ insertAdjacentHTML: (at, html) => added.push([at, html]) }), querySelectorAll: () => [] };
  vm.runInNewContext(doorScript(JSON.stringify("머리"), JSON.stringify("발")), { document: { getElementById: () => stage }, location: { pathname: "/a/1900-o/", hash }, history: { state: door ? { door } : null }, matchMedia: () => ({ matches: calm }), localStorage: { getItem: () => { if (blocked) throw new Error("막힘"); return JSON.stringify(saved); } }, setTimeout: (f) => timers.push(f), Date, JSON });
  return { stage, added, timers };
}
test("두 번 두드리면 열린다", () => { assert.equal(RAPS, 2); assert.match(rapWord(0), /두 번/); assert.match(rapWord(1), /한 번만 더/); assert.match(rapWord(2, false), /가져오고/); });
test("처음 여는 답장은 커튼부터 치고, 저장이 막혀 있어도 멈추지 않는다", () => { for (const x of [{}, { hash: "" }, { blocked: true }, { saved: ["/a/1900-x/"] }, { saved: null }]) { const { stage, added } = run(x); assert.equal(stage.className, "stage s-wait knock"); assert.equal(stage.dataset.first, "stage s-yes"); assert.deepEqual(added, [["beforebegin", "머리"], ["afterend", "발"]]); } });
test("움직임 줄이기, 이미 연 답장, 지난 약속은 처음부터 답이 보인다", () => {
  for (const x of [{ calm: true }, { saved: [KEY] }, { blocked: true, door: KEY }, { hash: "#335.200101.m01011410.2200.00" }, { hash: "#r9.6rCA.200101.m01011410.2200.00" }]) { const { stage, added } = run(x); assert.equal(stage.className, "stage s-yes", JSON.stringify(x)); assert.equal(added.length, 0); }
  assert.equal(run({ hash: "#e.200101.m01011410.2200.00" }).stage.className, "stage s-wait knock", "예시 답장은 언제 열어도 같은 화면이다");
});
test("main.mjs가 안 오면 지어 둔 답으로 되돌리고, 왔으면 건드리지 않는다", () => {
  const a = run(); a.timers[0](); assert.equal(a.stage.className, "stage s-yes"); assert.equal(a.stage.dataset.late, 1);
  const b = run(); delete b.stage.dataset.first; b.stage.className = "stage s-no"; b.timers[0](); assert.equal(b.stage.className, "stage s-no");
});
test("연 답장은 겹치지 않게 60개까지 기억하고, 이상한 값은 버린다", () => { assert.deepEqual(recall(["a", "b"], "b"), ["b", "a"]); assert.deepEqual(recall([1, null, "a"], "b"), ["b", "a"]); assert.deepEqual(recall({}, "a"), ["a"]); assert.equal(recall(Array.from({ length: 90 }, (_, i) => `k${i}`), "x").length, 60); });
test("두드리기 전에도 답과 할 일이 글로 있고, 바로 보기 단추가 있다", () => {
  for (const k of Object.keys(ANSWERS)) { const t = signHeard("19:00", k); assert.ok(t.includes(ANSWERS[k]) && t.includes("바로 보기")); assert.ok(doorHead(["저녁 7시,", "열까요?"], t).includes(`<p class="sr">${t}</p>`)); }
  assert.ok(doorHead(["가"], "<b>").includes("&lt;b&gt;")); assert.match(doorFoot(), /<button[^>]*id="peep">바로 보기/); assert.match(doorFoot(), /가게로 연락이 가지는 않아요/);
});
test("답이 나온 뒤에도 보낸 사람의 답이라는 말이 남고, 모를 때만 대답이 없다고 한다", () => {
  const shop = demoShop(demo), o = { date: "2026-12-29", time: "19:00", n: 0 };
  for (const [k, sealed] of [["o", "m-1229-1410-21:00-0-o"], ["x", "m-1229-1410--0-x"], ["n", "m-1229-1410--0-n"]]) {
    const html = slip({ ...unseal(sealed, shop, o.time, o.date), past: false }, o, { slug: "jeju", name: "제주" }, { week: "2026-12-20" }, { choice: { ok: [], out: [] }, today: "2026-12-29", keeps: true });
    assert.match(html.replace(/<[^>]+>/g, "").replace(/\u00a0/g, " "), /보낸 사람이 12\/29 14:10에 지도에서 보고 적었어요/); assert.equal(html.includes("대답이 없어요"), k === "n"); assert.match(signLine(k), /보낸 사람/);
  }
  const mine = slip(answer(answer(start(shop), "ask", { by: "map" }), "none", { at: "14:10" }), o, { slug: "jeju", name: "제주" }, { week: "2026-12-20" }, { choice: { ok: [], out: [] }, today: "2026-12-29", keeps: true }); assert.ok(!mine.includes("대답이 없어요"), "보내는 사람 화면에는 없다");
});
test("지은 답장 쪽 81개의 첫 HTML에는 답이 글로 있고 두드리라는 말은 스크립트 안에만 있다", { skip: !built && "빌드한 뒤에 본다" }, () => {
  let n = 0;
  for (const t of TIMES) for (const k of Object.keys(ANSWERS)) {
    const html = read(`site/a/${t.replace(":", "")}-${k}/index.html`), text = html.replace(/<script[\s\S]*?<\/script>/g, "");
    assert.ok(text.includes(`<span>${timeWord(t)},</span> <span>${ANSWERS[k]}.</span>`) && !/knock|두드/.test(text)); assert.ok(html.includes("s-wait knock"));
    for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(js); n++;
  }
  assert.equal(n, 81); for (const p of ["index.html", "demo/index.html", "404.html"]) assert.ok(!read(`site/${p}`).includes("s-wait knock"), p);
});
