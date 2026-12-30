// node --test  사람이 채운 확인표 결과: 센 수가 맞는지, 이상한 글이면 멈추는지, 없으면 아무 데도 안 나오는지.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rows } from "../scripts/checklist.mjs";
import { put, readVerdict, sentence, START, END } from "../scripts/verdict.mjs";

const read = (p) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), "utf8"), data = JSON.parse(read("data/genrank.json")), ids = JSON.parse(read("data/ids.json")), list = rows(data, ids);
const text = (f, week = data.meta.week) => [`영업시간 확인 0/26곳 (AI 답 ${week} 측정, 카카오맵과 견줌)`, "같다 0, 다르다 0, 못 찾음 0", ...list.map((r, i) => [r[0], r[1], r[2], `${r[3]}: ${r[4]}`, f(i)].join(" | "))].join("\n"), go = (t) => readVerdict(t, data, ids);
// 아래 숫자는 시험용으로 지어낸 것이다
test("세 가지 답을 센다", () => assert.deepEqual(go(text((i) => (i < 5 ? "다르다 → 11:00~20:00 (12/30 10:00)" : i < 8 ? "못 찾음 (12/30 10:01)" : "같다 (12/30 10:02)"))), { week: data.meta.week, all: list.length, same: list.length - 8, diff: 5, missing: 3 }));
test("문장은 26곳이 어떤 곳인지와 견준 수를 숨기지 않는다", () => {
  const w = "AI 둘 이상이 추천했고 시간이 적힌 카페 26곳", go2 = (same, diff, missing, formal) => sentence({ all: 26, same, diff, missing }, formal);
  assert.equal(go2(20, 6, 0), `${w}을 사람이 카카오맵과 맞춰 보니 6곳이 달랐어요.`); assert.equal(go2(26, 0, 0, true), `${w}을 사람이 카카오맵과 맞춰 보니 모두 같았습니다.`);
  assert.equal(go2(18, 5, 3), `${w}을 사람이 카카오맵과 맞춰 봤어요. 지도에서 시간을 찾은 23곳 가운데 5곳이 달랐어요.`); assert.equal(go2(23, 0, 3), `${w}을 사람이 카카오맵과 맞춰 봤어요. 지도에서 시간을 찾은 23곳은 모두 같았어요.`);
  assert.equal(go2(7, 3, 0, true), `${w} 중 10곳을 사람이 카카오맵과 맞춰 봤습니다. 그중 3곳이 달랐습니다.`);
});
test("이상한 글이면 넣지 않는다", () => {
  const good = text(() => "같다 (12/30 10:00)"); for (const [t, why] of [["아무 글", /복사한 글이 아니/], [text(() => "같다 (x)", "2026-12-13"), /자료의 결과/], [text(() => "아직"), /아직 없어요/], [good.split("\n").slice(0, -1).join("\n"), /25곳만/], [text((i) => (i ? "같다 (x)" : "비슷")), /못 알아본/], [good.replace(list[0][1], "없는집"), /없는 가게/], [good + "\n" + good.split("\n").at(-1), /두 번/], [good.replace(list[3][4], "매일 01:00~02:00"), /지금 자료와/]]) assert.throws(() => go(t), why);
});
test("표시 사이만 바꾼다", () => { const a = `앞${START}옛 문장${END}뒤`; assert.equal(put(a, "새"), `앞${START}새${END}뒤`); assert.equal(put(put(a, "새"), "새"), put(a, "새")); assert.throws(() => put("없음", "x")); assert.ok(read("README.md").includes(`${START}`)); });
test("결과가 없으면 첫 화면에도 README에도 문장이 없다", { skip: existsSync(fileURLToPath(new URL("../data/verdict.json", import.meta.url))) && "결과가 들어와 있다" }, () => { assert.ok(read("README.md").includes(START + END)); if (existsSync(fileURLToPath(new URL("../site/index.html", import.meta.url)))) assert.ok(!/맞춰 (봤|보니)|class="verdict"/.test(read("site/index.html"))); });

test("달랐던 가게 목록이 센 수와 같고, AI가 적은 시간이 자료와 같다", () => {
  const v = JSON.parse(read("data/verdict.json")), x = JSON.parse(read("data/differed.json")), g = JSON.parse(read("data/genrank.json"));
  assert.equal(x.week, v.week); assert.equal(x.shops.length, v.diff);
  const all = Object.values(g).flatMap((r) => (Array.isArray(r) ? r : [])).flatMap((r) => r.shops ?? []);
  for (const y of x.shops) {
    const s = all.find((z) => z.id === y.id), [open, close] = y.ai.match(/\d\d:\d\d/g).map((w) => +w.slice(0, 2) * 60 + +w.slice(3));
    assert.ok(s?.said.some((h) => h.rules.some((r) => r.open === open && r.close === close)), y.id);
  }
});
