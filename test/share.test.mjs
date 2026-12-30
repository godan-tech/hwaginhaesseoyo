// node --test  짧은 답장 주소: 보낸 값이 그대로 돌아오는지, 이상한 값을 버리는지, 번호가 안 바뀌는지, 지은 쪽이 맞는지.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ANSWERS, TIMES, share, start, timeWord, unseal, unshare } from "../app/view.mjs";
import { addIds, checkIds } from "../scripts/ids.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), read = (p) => readFileSync(root + p, "utf8");
const ids = JSON.parse(read("data/ids.json")), data = JSON.parse(read("data/genrank.json"));
const x = { no: 335, name: "가게", region: 9, date: "2026-12-29", time: "19:00", n: 0 }, open = "m-1229-1410-22:00-0-o";
const parts = (url) => { const [path, hash] = url.split("#"); return [path, hash, path.at(-2)]; };

test("보낸 값이 그대로 돌아온다", () => {
  assert.equal(share(x, open), "a/1900-o/#335.261229.m12291410.2200.00");
  for (const [sealed, n] of [[open, 0], ["m-1229-1410-새벽-1-o", 10], ["t-1229-0905--1-o", 4], ["m-1228-1410--0-x", 0], ["b-1229-1410--0-n", 2], ["p-1229-1410-22:00-0-o", 0], ["i-1229-1410--0-x", 0]]) {
    const [, hash, k] = parts(share({ ...x, n }, sealed)), got = unshare(hash, k);
    assert.deepEqual(got, { no: 335, date: x.date, n, got: sealed }); assert.ok(unseal(got.got, { id: "x", name: "x" }, x.time, x.date), sealed);
  }
});
test("시각 27개와 답 셋이 모두 다른 쪽으로 간다", () => assert.equal(new Set(TIMES.flatMap((time) => ["o", "x", "n"].map((k) => parts(share({ ...x, time }, `m-1229-0800--0-${k}`))[0]))).size, 81));
test("목록에 없는 가게는 이름째 오간다", () => {
  for (const name of ["동네 커피집", "Café & <b>빵</b> \"집\"", "가".repeat(60), "커피☕집"]) { const [, hash, k] = parts(share({ ...x, no: undefined, name }, open)); assert.match(hash, /^[\w.-]+$/); assert.deepEqual([unshare(hash, k).name, unshare(hash, k).region], [name.slice(0, 40), 9]); }
});
test("이상한 값은 버린다", () => {
  const ok = "335.261229.m12291410.2200.00", b64 = (s) => Buffer.from(s).toString("base64url");
  assert.ok(unshare(ok, "o"));
  for (const bad of [undefined, null, "", "data", "335", ok.slice(0, -1), `${ok}0`, `${ok}\n`, "<img src=x onerror=alert(1)>", "__proto__.261229.m12291410.2200.00", "-1.261229.m12291410.2200.00", "1e3.261229.m12291410.2200.00", "335.261329.m12291410.2200.00", "335.260230.m12291410.2200.00", "335.261229.z12291410.2200.00", "335.261229.m12291410.2200.07", "r9.%%%%.261229.m12291410.2200.00", `r9.${Buffer.from([255, 254, 253]).toString("base64url")}.261229.m12291410.2200.00`, `r9.${b64("\u200b \n")}.261229.m12291410.2200.00`]) assert.equal(unshare(bad, "o"), null, String(bad));
  assert.equal(unshare(ok, "z"), null); assert.equal(unshare(ok, "x"), null, "안 연다는데 닫는 시간이 있으면 버린다");
  assert.equal(unshare(`r9.${b64("커피\u202e집\n둘")}.261229.m12291410.2200.00`, "o").name, "커피집둘");
  for (const seal of ["335.261229.m13991410.2200.00", "335.261229.m12292560.2200.00", "335.261229.m12291410.1800.00", "335.261229.m12291410.2599.00", "335.261229.m12301410.2200.00"]) assert.equal(unseal(unshare(seal, "o")?.got, start({ id: "x" }).now, "19:00", "2026-12-29"), null, seal);
});
test("가게마다 번호가 하나고, 이름과 동네가 자료와 같다", () => {
  assert.equal(new Set(ids.shops.map(([no]) => no)).size, ids.shops.length); let n = 0;
  for (const r of data.all) for (const s of r.shops) { const row = ids.shops.find((x) => x[1] === s.id); assert.ok(row, s.id); assert.equal(row[3], r.slug); assert.equal(row[2], s.name); n++; }
  assert.equal(n, data.all.reduce((a, r) => a + r.shops.length, 0));
});
test("새 주에 가게가 바뀌어도 옛 번호는 그대로다", () => {
  const next = structuredClone(data.all); next[0].shops = [{ id: "새집-seoul-gangnam", name: "새집" }, ...next[0].shops.slice(5).reverse()];
  const after = addIds(ids, next); assert.deepEqual(after.shops.slice(0, ids.shops.length), ids.shops); assert.deepEqual(after.shops.slice(ids.shops.length), [[ids.next, "새집-seoul-gangnam", "새집", "seoul-gangnam"]]); assert.deepEqual(addIds(after, next), after);
});
test("줄 순서를 뒤집거나 줄을 지워도 번호는 그 가게 것이다", () => {
  const no = new Map(ids.shops.map((x) => [x[1], x[0]])), back = { ...ids, regions: ids.regions.toReversed(), shops: ids.shops.toReversed() }, more = [...data.all, { slug: "daegu", shops: [{ id: "새집-daegu", name: "새집" }] }];
  const after = addIds(back, more); for (const x of after.shops) if (no.has(x[1])) assert.equal(x[0], no.get(x[1])); assert.deepEqual(after.shops.at(-1), [ids.next, "새집-daegu", "새집", "daegu"]); assert.deepEqual(after.regions.at(-1), [10, "daegu"]);
  const cut = { ...ids, shops: ids.shops.slice(0, -3) }; assert.equal(addIds(cut, [{ slug: "jeju", shops: [{ id: "a", name: "a" }] }]).shops.at(-1)[0], ids.next, "지운 번호를 다시 쓰지 않는다");
  assert.throws(() => checkIds({ ...ids, shops: [...ids.shops, [0, "b", "b", "jeju"]] }), /번호가 두 번/); assert.throws(() => checkIds({ ...ids, next: 5 }), /next/);
});
test("판5에서 준 번호와 같다", () => { for (const [no, name] of [[0, "포스톤즈 커피로스터스 삼성본점"], [355, "제주당"]]) assert.equal(ids.shops.find((x) => x[0] === no)[2], name); });
test("지은 답장 쪽 81개에 제 그림과 제목이 있다", { skip: !existsSync(`${root}site/a`) && "node scripts/build.mjs 를 먼저 돌려야 본다" }, () => {
  assert.equal(readdirSync(`${root}site/a`).length, 81); const seen = new Set();
  for (const time of TIMES) for (const k of Object.keys(ANSWERS)) {
    const key = `${time.replace(":", "")}-${k}`, html = read(`site/a/${key}/index.html`), meta = (p) => html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))?.[1], word = `${timeWord(time)}, ${ANSWERS[k]}`;
    assert.equal(meta("og:title"), word); assert.ok(meta("og:image").endsWith(`/og/a/${key}.png`)); assert.ok(html.includes(`<title>${word}</title>`) && html.includes('content="noindex"'));
    const png = readFileSync(`${root}site/og/a/${key}.png`); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]); seen.add(png.toString("base64"));
  }
  assert.equal(seen.size, 81, "그림이 서로 다르다");
});
