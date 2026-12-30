// node --test  대신 갈 곳: 자료로만 남기는지, 차례가 순위가 아닌지, 사람이 고른 것만 답장과 주소에 실리는지.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { answer, choices, extra, message, share, farLine, saysWord, spares, start, unshare } from "../app/view.mjs";

const data = JSON.parse(readFileSync(fileURLToPath(new URL("../data/genrank.json", import.meta.url)), "utf8"));
const o = { kind: "cafe", date: "2026-12-29", time: "19:00", n: 0 }, all = [0, 1, 2, 3, 4, 5, 6];
const mk = (id, { ais = [2], mentions = 1, close = 1320, days = all, off = [], every = [], lat = null, lng = null, said } = {}) => ({ id, name: id, ais, every, mentions, trials: 26, said: said ?? [{ by: ais[0], rules: [{ days, open: 600, close }], off }], lat, lng, leaves: ["places-cafes"], permit: { status: "open" }, no: 7 });
const from = mk("가", { lat: 37.5, lng: 127 }), ids = (pool, when = o, tried) => spares(from, pool, when, tried).map((x) => x.shop.id);

test("그 시각에 연다고, 한 시간 이상 남는다고 적힌 곳만 고른다", () => {
  assert.deepEqual(ids([mk("한시간", { close: 1200 }), mk("오십구분", { close: 1199 }), mk("닫음", { close: 1140 }), mk("시간없음", { said: [] }), mk("여는시간만", { close: null }), mk("그날쉼", { off: [2] }), mk("다른요일", { days: [3] })]), ["한시간"]);
});
test("차례는 거리, 모르면 날마다 섞는다. 추천 수와 횟수는 쓰지 않는다", () => {
  const near = mk("가까움", { lat: 37.501, lng: 127 }), mid = mk("중간", { lat: 37.51, lng: 127, ais: [0, 2, 3], mentions: 20 }), blind = ["나", "다", "라", "마", "바"].map((x, i) => mk(x, { ais: i ? [0] : [0, 1, 2, 3], mentions: 20 - i }));
  assert.deepEqual(ids([...blind, mid, near]).slice(0, 2), ["가까움", "중간"]);
  const many = (pool) => pool.map((x, i) => ({ ...x, ais: [0, 1, 2, 3], mentions: i })); assert.deepEqual(ids(blind), ids(many(blind)), "추천 수를 바꿔도 차례가 같다"); assert.deepEqual(ids(blind), ids(blind.toReversed()), "자료 순서와 상관없다");
  const firsts = new Set(Array.from({ length: 20 }, (_, d) => ids(blind, { ...o, date: `2027-01-${String(d + 1).padStart(2, "0")}` })[0])); assert.ok(firsts.size >= 4, [...firsts].join());
  assert.deepEqual(ids([mk("나"), mk("다")], o, ["나"]), ["다"]); assert.ok(!ids([from]).length);
});
test("같은 시를 먼저, 하나도 없을 때만 다른 시를 밝혀서 보여 준다", () => {
  const z = (x, zone) => ({ ...x, zone }), f = z(mk("가", { lat: 33.25, lng: 126.5 }), "서귀포시"), far = z(mk("다른시", { lat: 33.5, lng: 126.5 }), "제주시");
  assert.deepEqual(spares(f, [z(mk("같은시"), "서귀포시"), far, mk("모름")], o).map((x) => x.shop.id).sort(), ["같은시", "모름"]);
  const [x] = spares(f, [far], o); assert.equal(farLine(x), "다른 시(제주시), 약 27.8km"); assert.equal(farLine(spares(f, [z(mk("같은시"), "서귀포시")], o)[0]), "같은 서귀포시, 거리는 모름");
});
test("이름으로 찾은 자리는 그렇게 적고, 그 자리로 재서 멀다고 빼지 않는다", () => {
  const g = (x) => ({ ...x, spot: "name" }); assert.equal(farLine(spares(from, [g(mk("나", { lat: 37.504, lng: 127 }))], o)[0]), "약 400m, 이름으로 찾은 자리"); assert.equal(farLine(spares(from, [g(mk("나", { lat: 37.7, lng: 127 }))], o)[0]), "거리는 모름"); assert.equal(farLine(spares(g(from), [mk("나", { lat: 37.504, lng: 127 })], o)[0]), "약 400m, 이름으로 찾은 자리");
});
test("답을 바꾸면 골라 둔 곳이 빠진다", () => { const m = answer(answer(go("shut", [mk("나")], [["alt", "나"]])[0], "redo", {}), "none", { at: "14:20" }); assert.equal(extra(m, o, [mk("나")], "2026-12-20").alt, null); });
test("자리를 둘 다 알면 직선 5km 안만, 모르면 남긴다", () => assert.deepEqual(ids([mk("먼곳", { lat: 37.6, lng: 127 }), mk("가까운곳", { lat: 37.51, lng: 127, mentions: 2 }), mk("모름"), mk("같은자리", { lat: 37.5, lng: 127 })]), ["가까운곳", "모름"]));
test("시간을 적은 AI와 자료를 모은 곳을 나눠 말한다", () => {
  const [x] = spares(from, [mk("나", { close: 1260, lat: 37.51, lng: 127 })], o); assert.equal(saysWord(x.says), "구글 AI 개요 답에는 21:00까지라고 적혀 있어요"); assert.equal(farLine(x), "약 1.1km"); assert.equal(farLine(spares(from, [mk("나")], o)[0]), "거리는 모름");
  assert.equal(saysWord(spares(from, [mk("나", { said: [{ by: 0, rules: [{ days: all, open: 0, close: 1440 }], off: [] }] })], o)[0].says), "Claude 답에는 24시간이라고 적혀 있어요");
});
const go = (k, pool, more = []) => { let m = answer(answer(start(from), "ask", { by: "map" }), k, { at: "14:10" }); for (const [w, v] of more) m = answer(m, w, { value: v }); const x = extra(m, o, pool, "2026-12-20"); return [m, x, message(m, { day: "오늘", time: "저녁 7시", n: 0, ...x })]; };
test("고르지 않으면 답장에 없고, 고른 곳만 들어간다", () => {
  const pool = [mk("나"), mk("다")];
  for (const k of ["shut", "none"]) {
    const [, x, t] = go(k, pool); assert.equal(x.alt, null); assert.equal(x.list.length, 2); assert.ok(!t.includes("어때요"));
    const [, y, u] = go(k, pool, [["alt", "다"]]); assert.equal(y.alt.name, "다"); assert.match(u, /여기는 어때요: 다\n구글 AI 개요 답에는 22:00까지라고 적혀 있어요 \(GenRank\.com이 12\/20에 모은 AI 답\)\. 거리는 모름\.\n이곳도 아직 확인 전이에요/); assert.ok(!/추천|위\b/.test(u));
    assert.equal(go(k, pool, [["alt", "다"], ["alt", "나"]])[1].alt.name, "나"); assert.equal(go(k, pool, [["alt", "다"], ["alt", "다"]])[1].alt, null, "다시 누르면 뺀다");
  }
  assert.equal(go("open", pool, [["alt", "다"]])[1].alt, null); assert.deepEqual(go("shut", [mk("나", { said: [] })])[1].list, []);
});
test("AI가 적은 시간은 지도에서 본 것과 다를 때만 답장에 적는다", () => {
  const ref = (last, how = "map") => { let m = answer(answer(start(from), "ask", { by: how }), "open", { at: "14:10", value: last }); return extra(m, o, [], "2026-12-20").ref; };
  assert.equal(ref("22:00"), null); assert.match(ref("21:00"), /^참고: 구글 AI 개요 답에는 매일 10:00~22:00/); assert.ok(ref(undefined)); assert.equal(ref(undefined, "me"), null);
});
test("자리가 없으면 다음 곳을 대신 정하지 않고 고르게 한다", () => {
  const pool = [mk("나"), mk("다")], m = answer(answer(answer(start(from), "ask", { by: "map" }), "open", { at: "14:10" }), "full", { pool, o }); assert.ok(m.end); const n = answer(m, "go", { pool, to: "다" }); assert.equal(n.now.id, "다"); assert.equal(n.log[0].why, "full"); assert.ok(!n.end);
});
test("대안을 확인하면 그 가게의 답장이 되고 앞 가게는 첫 줄에 남는다", () => {
  const pool = [mk("나"), mk("다")], [m] = go("shut", pool), b = answer(answer(answer(m, "next", { pool, o, to: "다", at: "14:12" }), "ask", { by: "map" }), "open", { at: "14:13", value: "22:00" });
  assert.equal(b.now.id, "다"); assert.match(message(b, { day: "오늘", time: "저녁 7시", n: 0 }), /^가: 오늘 저녁 7시에 안 열어요\n오늘 저녁 7시 다에서 봐요\.\n확인했어요/);
  assert.ok(answer(m, "next", { pool: [], o, at: "14:12" }).end);
});
test("주소에 대안 번호가 실리고, 연다는 답장에는 안 실린다", () => {
  const x = { no: 3, date: o.date, time: o.time, n: 0, alt: 341 }, u = share(x, "m-1229-1410--0-x"); assert.equal(u, "a/1900-x/#3.261229.m12291410.0.00.341"); assert.equal(unshare(u.split("#")[1], "x").alt, 341);
  assert.ok(!share(x, "m-1229-1410--0-o").includes("341")); assert.equal(unshare("3.261229.m12291410.0.00.341", "o"), null); assert.equal(unshare("3.261229.m12291410.0.00.x", "x"), null); assert.equal(unshare("e.261229.m12291410.0.00.g", "x").alt, "g"); assert.equal("alt" in unshare("3.261229.m12291410.0.00", "x"), false);
});
test("실제 자료: 모든 동네·요일·시각에서 고른 곳이 규칙에 맞는다", () => {
  let n = 0, none = 0; for (const r of data.all) for (let d = 27; d < 34; d++) for (const time of ["10:00", "19:00", "21:30"]) {
    const date = new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10), day = new Date(Date.UTC(2026, 11, d)).getUTCDay(), t = +time.slice(0, 2) * 60 + +time.slice(3), pool = choices(r.shops, { kind: "cafe", date, time }).ok, got = spares(pool[0], pool, { date, time });
    for (const { shop: s } of got) { assert.ok(s.said.some((h) => !h.off.includes(day) && h.rules.some((x) => x.days.includes(day) && x.open <= t && t + 60 <= x.close)), s.id); assert.ok(["open", "unchecked"].includes(s.permit.status)); }
    const far = got.map((x) => x.far); assert.deepEqual(far, [...far].sort((x, y) => (x ?? 1e9) - (y ?? 1e9))); for (const x of got) assert.ok(x.far === null || x.other || (x.far > 0 && x.far <= 5000)); assert.ok(!got.some((x) => pool[0].zone && x.shop.zone && pool[0].zone !== x.shop.zone) || got.every((x) => x.other));
    got.length ? n++ : none++;
  } assert.ok(n > 100 && none > 0, `${n} ${none}`);
});
