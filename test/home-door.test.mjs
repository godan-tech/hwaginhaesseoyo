// node --test  첫 화면의 문: 두 번에 열리는지, 팻말의 말이 자료와 같은지, 열리기 전에 답이 새지 않는지, 날마다 차례가 바뀌는지.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RAPS, choices, doorsOf, hiDoor, hydrate, isTold, says, timeWord } from "../app/view.mjs";

const d = JSON.parse(readFileSync(fileURLToPath(new URL("../data/genrank.json", import.meta.url)), "utf8"));
const when = { kind: "cafe", date: "2026-12-31", time: "19:00", n: 0, base: "/" };
const all = d.all.map((r) => { const o = { ...when, region: r.slug }; return { o, ok: choices(hydrate(r).shops, o).ok }; }).filter((x) => x.ok.length);

test("두드리기 전에는 가게 이름만 보이고 AI 답은 없다", () => { for (const { o, ok } of all) for (const n of [0, 1]) { const h = hiDoor(ok, o, { i: 0, n }); assert.match(h, /s-wait/); assert.match(h, /data-rap/); assert.doesNotMatch(h, /AI 말로는|연대요|시간 없음/); } });
test("두 번 두드리면 그 가게에 대해 AI가 적은 말과 원본 링크가 나온다", () => {
  let n = 0;
  for (const { o, ok } of all) doorsOf(ok, o).forEach((s, i) => {
    const h = hiDoor(ok, o, { i, n: RAPS }), w = says(s, o.date, o.time), cls = { open: "ai-o", shut: "s-x", none: "ai-n", split: "ai-n" }[w.k];
    assert.ok(h.includes(`class="eg ${cls}"`), s.name); if (w.k === "open" || w.k === "shut") assert.ok(h.includes(w.t) && h.includes(`${timeWord(o.time)}에 ${w.k === "open" ? "연대요" : "안 연대요"}`), s.name);
    assert.match(h, /href="https:\/\/www\.genrank\.com\/[^"]+"[^>]*>[^<]*GenRank\.com 원본/); assert.doesNotMatch(h, /s-yes|확인했어요/, "사람이 확인했다는 연두색 팻말은 쓰지 않는다"); n++;
  });
  assert.ok(n > 300);
});
test("시간이 적힌 가게가 앞이고, 다 두드리면 처음 문으로 돌아온다", () => { for (const { o, ok } of all) { const l = doorsOf(ok, o), k = l.findIndex((s) => !isTold(s)); assert.ok(k < 0 || l.slice(k).every((s) => !isTold(s))); assert.equal(hiDoor(ok, o, { i: l.length }).replace(/data-i="\d+"/, ""), hiDoor(ok, o, { i: 0 }).replace(/data-i="\d+"/, "")); } });
test("날마다 첫 문이 바뀐다", () => { const { ok, o } = all.find((x) => x.o.region === "jeju"), first = new Set(Array.from({ length: 14 }, (_, i) => doorsOf(ok, { ...o, date: `2027-01-${String(i + 1).padStart(2, "0")}` })[0].id)); assert.ok(first.size >= 4, `두 주에 ${first.size}곳`); });
