// node --test  동네 불빛: 켜진 창문이 AI가 적은 시간과 같은지, 센 수가 원래 자료를 따로 센 것과 같은지, 제목이 자료보다 앞서 말하지 않는지.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TIMES, hydrate, lights, lit, street, streetOf, streetRows } from "../app/view.mjs";

const d = JSON.parse(readFileSync(fileURLToPath(new URL("../data/genrank.json", import.meta.url)), "utf8"));
const date = "2026-12-31", day = 4, st = streetOf(d.all.map((r) => hydrate(r)), date);
// 화면 코드를 쓰지 않고 자료의 분 단위 숫자로 다시 센다
const raw = d.all.flatMap((r) => r.shops.filter((s) => s.permit.status !== "unsure" && s.said.some((h) => h.rules.some((x) => x.open !== null && x.close !== null))).map((s) => ({ city: /^(seoul|busan)/.test(r.slug), said: s.said })));
const openAt = (s, m) => s.said.some((h) => !h.off?.includes(day) && h.rules.some((x) => x.days.includes(day) && x.open !== null && x.close !== null && m >= x.open && m < x.close));

test("시각마다 켜진 창문 수가 자료를 따로 센 수와 같다", () => { for (const time of TIMES) { const m = +time.slice(0, 2) * 60 + +time.slice(3), n = lights(st, { date, time }); assert.equal(n.city.on, raw.filter((s) => s.city && openAt(s, m)).length, time); assert.equal(n.town.on, raw.filter((s) => !s.city && openAt(s, m)).length, time); } });
test("README에 적은 수가 자료와 같다", () => { const n = lights(st, { date, time: "19:00" }), md = readFileSync(fileURLToPath(new URL("../README.md", import.meta.url)), "utf8"); assert.ok(md.includes(`서울·부산은 ${n.city.all}곳 중 ${n.city.on}곳`)); assert.ok(md.includes(`전주·강릉·여수·제주는 ${n.town.all}곳 중 ${n.town.on}곳`)); });
test("창문마다 가게 이름과 AI가 적은 시간이 글로도 있고, 동네마다 원본 질문 링크가 있다", () => { const h = streetRows(st, { date, time: "19:00" }), all = st.flatMap((r) => r.shops); assert.equal((h.match(/data-w=/g) ?? []).length, all.length); assert.equal((h.match(/genrank\.com\/ko-kr\/q\/places-cafes--/g) ?? []).length, st.length); assert.doesNotMatch(h, /aria-label="[^"]*undefined/); });
test("한 줄 안에서는 늦게 닫는 곳이 왼쪽이라 오른쪽 창문부터 꺼진다", () => { for (const time of ["18:00", "19:00", "20:00", "21:00", "22:00"]) for (const li of streetRows(st, { date, time }).split("<li ").slice(1)) assert.doesNotMatch([...li.matchAll(/class="win (\w+)"/g)].map((m) => m[1]).join(" "), /off.*on/, time); });
test("제목에는 저녁에 정말 먼저 꺼지는 동네만 나오고, 차이가 없으면 그 말을 하지 않는다", () => {
  const h2 = (x) => street(x, { date, time: "19:00" }, d.meta, d.meta.verdict).match(/<h2>(.*?)<\/h2>/)[1];
  assert.match(h2(st), /^강릉·여수·제주는/); assert.doesNotMatch(h2(st), /전주/);
  assert.doesNotMatch(h2(st.filter((r) => /seoul|busan/.test(r.slug))), /먼저/);
});
test("시간을 안 적은 가게와 벽에서 뺀 가게는 창문이 없다", () => { const ids = new Set(st.flatMap((r) => r.shops).map((s) => s.id)); assert.equal(ids.size, raw.length); for (const s of st.flatMap((r) => r.shops)) assert.notEqual(lit(s, { date, time: "14:00" }), undefined); });
