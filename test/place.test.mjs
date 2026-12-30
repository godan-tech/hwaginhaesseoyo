// node --test  적힌 동네를 바로 읽는지, 같은 이름이 여러 곳이면 짐작하지 않고 묻는지, 직접 친 가게에서 묻는 화면과 원본 링크.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { answer, choices, demoShop, own, placeOf, slip, sourceUrl, start } from "../app/view.mjs";

const read = (p) => JSON.parse(readFileSync(fileURLToPath(new URL(`../data/${p}`, import.meta.url)), "utf8")), data = read("genrank.json");
const at = (t, name) => { const r = placeOf(t, name); return r?.ask ? r.ask.map((x) => x.slug) : r ? r.zone ? `${r.slug} ${r.zone}` : r.slug : null; };
const same = (list, name) => { for (const [t, want] of list) assert.deepEqual(at(t, name), want, t); };

test("성산동은 서울 마포, 성산읍과 성산일출봉은 제주다", () => same([["성산동", "seoul-mapo"], ["마포 성산동", "seoul-mapo"], ["서울 성산", "seoul-mapo"], ["성산읍", "jeju 서귀포시"], ["성산일출봉", "jeju 서귀포시"], ["제주 성산", "jeju 서귀포시"], ["강릉 성산면", "gangneung"], ["창원 성산구", null], ["창원 성산동", null]]));
test("같은 이름이 여러 곳이면 묻는다", () => same([["성산", ["seoul-mapo", "jeju", "gangneung"]], ["북촌", ["seoul-jongno", "jeju"]], ["서교동", ["seoul-mapo", "yeosu"]], ["논현동", ["seoul-gangnam"]], ["신사동", ["seoul-gangnam"]], ["서울 신사동", ["seoul-gangnam"]], ["합정동", ["seoul-mapo"]], ["인사동", ["seoul-jongno"]], ["서면", ["busan-seomyeon"]], ["가로수길", ["seoul-gangnam"]], ["한림", ["jeju"]], ["안덕", ["jeju"]], ["남원", ["jeju"]], ["강남 마포", ["seoul-gangnam", "seoul-mapo"]], ["부산", ["busan-haeundae", "busan-seomyeon"]]]));
test("시나 구, 역까지 적으면 묻지 않는다", () => same([["서울 논현동", "seoul-gangnam"], ["논현역", "seoul-gangnam"], ["강남구 신사동", "seoul-gangnam"], ["합정역", "seoul-mapo"], ["부산서면", "busan-seomyeon"], ["부산진구 서면", "busan-seomyeon"], ["북촌한옥마을", "seoul-jongno"], ["제주 북촌", "jeju 제주시"], ["여수 서교동", "yeosu"], ["제주 남원", "jeju 서귀포시"], ["제주시 애월읍", "jeju 제주시"], ["서귀포 중문", "jeju 서귀포시"], ["홍대입구역", "seoul-mapo"], ["제주도", "jeju"]]));
test("자료가 없는 다른 시의 같은 이름은 우리 동네로 읽지 않는다", () => same(["인천 논현동", "인천논현동", "은평구 신사동", "평택 합정동", "진주 인사동", "춘천 서면", "대구 종로", "김해 한림면", "청송 안덕면", "창원 가로수길", "춘천 한림대", "강남대역", "강남동", "충북대 중문", "코엑스 마곡", "여수동", "강서면", "성수면", "월정리역", "남원시", "잠실", "", "대전역"].map((t) => [t, null])));
test("가게 이름에서는 동네로 끝나거나 지점이 적힌 말만 읽는다", () => {
  same([["연남동 어떤커피", "seoul-mapo"], ["연남동어떤커피", "seoul-mapo"], ["어떤커피 연남점", "seoul-mapo"], ["어떤커피연남점", "seoul-mapo"], ["제주국수 홍대점", "seoul-mapo"], ["어떤커피 서면역점", "busan-seomyeon"], ["논현동 커피", ["seoul-gangnam"]], ["성산 카페", ["seoul-mapo", "jeju", "gangneung"]]], true);
  same(["우리동네커피집", "강릉커피", "강릉커피 대전점", "전주콩나물국밥", "강서면옥", "서울 국밥집", "본점"].map((t) => [t, null]), true);
});

const o = { region: "seoul-mapo", kind: "cafe", date: "2026-12-29", time: "19:00", n: 0 }, regionOf = (slug) => data.all.find((r) => r.slug === slug), nameOf = Object.fromEntries(data.regions.map((r) => [r.slug, r.name]));
const view = (memo, slug = "seoul-mapo", more = {}) => { const r = regionOf(slug); return slip(memo, { ...o, region: slug }, { ...r, name: nameOf[slug] }, data.meta, { choice: choices(r.shops, o), today: o.date, ...more }); };
const typed = (name, k, more = {}) => ({ ...answer(answer(start(own(`직접-${name}`, "seoul-mapo")), "ask", { by: "map" }), k, { at: "14:10" }), ...more });
test("시간을 다시 못 찾아도 자료 없는 동네라고 말한다", () => {
  assert.match(view(typed("우리동네커피집", "none")), /어느 동네/);
  for (const k of ["none", "shut"]) { const h = view(typed("우리동네커피집", k, { town: "잠실" })); assert.match(h, /“잠실”의 자료는 없어요/, k); assert.match(h, /id="town"/, k); assert.ok(!h.includes('class="opt"'), k); }
});
test("이름에 동네가 있으면 다시 묻지 않고, 여러 뜻이면 고르게 한다", () => {
  for (const k of ["none", "shut"]) {
    const h = view(typed("연남동 어떤커피", k, { here: true })); assert.ok(!h.includes('id="town"') && h.includes('data-a="alt"') && h.includes("서울 마포에서 찾았어요"), k);
    const q = view(typed("성산 카페", k)); assert.match(q, /“성산”, 어디예요\?/); assert.equal(q.match(/data-a="spot"/g).length, 4, k); assert.ok(!q.includes('data-a="alt"'), k);
    assert.ok(view(typed("성산 카페", k, { off: true })).includes('id="town"'), k);
  }
});
test("고른 곳과 받은 답장에 원본 링크가 붙고, 지어낸 가게에는 없다", () => {
  const r = regionOf("seoul-mapo"), pool = choices(r.shops, o).ok, m = answer(answer(start(pool[9]), "ask", { by: "map" }), "shut", { at: "14:10" }); const before = view(m); assert.ok(before.includes(sourceUrl(pool[9], r.slug)), "고르기 전에도 그 가게의 원본"); for (const [, x] of before.matchAll(/data-a="alt" data-x="([^"]+)"/g)) assert.ok(before.includes(sourceUrl(pool.find((s) => s.id === x), r.slug)), "후보마다 원본");
  const id = /data-a="alt" data-x="([^"]+)"/.exec(view(m))[1], alt = pool.find((s) => s.id === id), h = view(answer(m, "alt", { value: id })); assert.ok(h.includes(`href="${sourceUrl(alt, r.slug)}"`)); assert.match(h, /나온 GenRank\.com 원본 · 12\/20 측정/); assert.ok(h.indexOf('class="orig"') > h.indexOf('data-a="copy"'), "복사 단추 아래");
  const got = view({ ...m, got: "12/29", alt: { shop: alt } }); assert.ok(got.includes(sourceUrl(alt, r.slug)) && got.includes(sourceUrl(pool[9], r.slug)));
  const d = answer(answer(start(demoShop(read("demo.json"))), "ask", { by: "map" }), "open", { at: "14:10" }); assert.ok(!view({ ...d, got: "12/29" }).includes('class="orig"')); assert.ok(!view(typed("우리동네커피집", "shut", { got: "12/29" })).includes('class="orig"'));
});
