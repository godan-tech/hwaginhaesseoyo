// node --test  시연용 가상 가게가 실제 자료와 숫자에 섞이지 않는지, 사람 확인표를 만들고 세는 것이 맞는지.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEMO, demoShop, share, silence, start, answer, message, unshare } from "../app/view.mjs";
import { count, readCsv, rows, toCsv, word } from "../scripts/checklist.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), read = (p) => readFileSync(root + p, "utf8");
const data = JSON.parse(read("data/genrank.json")), ids = JSON.parse(read("data/ids.json")), demo = JSON.parse(read("data/demo.json")), shop = demoShop(demo), flat = (s) => s.replace(/[\s()]/g, "");

test("가상 가게는 실제 자료와 번호표에 없다", () => { for (const f of ["data/genrank.json", "data/ids.json"]) assert.ok(!flat(read(f)).includes(flat(demo.name)) && !read(f).includes(DEMO), f); });
test("숫자는 가상 가게와 상관없이 381·62·63·26·0이다", { skip: data.meta.week !== "2026-12-20" && "12/20 자료에서만 본다" }, () => { const q = silence(data.all); assert.deepEqual([q.shops, q.told, q.many, q.manyTold, q.two], [381, 62, 63, 26, 0]); assert.deepEqual([q.from, q.day], [1, 2]); });
test("지은 쪽의 자료·이름 찾기·사이트맵·가게 쪽에도 없다", { skip: !existsSync(`${root}site/demo`) && "빌드한 뒤에 본다" }, () => {
  for (const f of readdirSync(`${root}site/data`)) assert.ok(!read(`site/data/${f}`).includes(demo.name) && !read(`site/data/${f}`).includes(DEMO), f);
  assert.equal(readdirSync(`${root}site/s`).length, 381); assert.ok(read("site/demo/index.html").includes('content="noindex"')); if (existsSync(`${root}site/sitemap.xml`)) assert.ok(!read("site/sitemap.xml").includes("demo"));
  const body = read("site/index.html").split('id="boot"')[0]; assert.ok(!body.includes(demo.name)); assert.ok(body.includes("제주 카페 54곳") || data.meta.week !== "2026-12-20", "처음 여는 동네는 제주");
});
test("예시 답장에는 늘 '예시 가게'가 붙고, 주소에는 번호 대신 e가 들어간다", () => {
  const url = share({ demo: true, name: demo.name, date: "2026-12-29", time: "19:00", n: 0 }, "m-1229-1410-21:00-0-o"); assert.equal(url, "a/1900-o/#e.261229.m12291410.2100.00");
  assert.deepEqual(unshare(url.split("#")[1], "o"), { demo: true, date: "2026-12-29", n: 0, got: "m-1229-1410-21:00-0-o" });
  for (const what of ["open", "shut", "none"]) assert.ok(message(answer(answer(start(shop), "ask", { by: "map" }), what, { at: "14:10" }), { day: "오늘", time: "저녁 7시", n: 0, url }).includes(`${demo.name}(예시 가게)`), what);
});

const list = rows(data, ids), fill = (r, v, a = "11:00~20:00", b = "가게 공식 계정", c = "12/30 10:00") => [...r.slice(0, 7), a, b, c, v];
test("확인표의 가게는 화면의 '시간이 적힌 곳'과 수가 같고 번호가 맞다", () => { assert.equal(list.length, silence(data.all).manyTold); for (const r of list) { assert.equal(ids.shops.find((x) => x[0] === r[0])[2], r[1]); assert.ok(r[4] && r[6].startsWith("https://map.kakao.com/")); } });
test("쉼표·따옴표·줄바꿈이 있어도 그대로 읽는다", () => { const odd = [1, '쉼표, "따옴표"\n둘째 줄', "제주", "", "평일 1, 주말 2", "2026-12-20", "", "", "", "", ""]; const [r] = readCsv(Buffer.from(toCsv([odd]))); assert.equal(r["가게"], odd[1]); assert.equal(r["AI가 적은 시간"], odd[4]); assert.ok(toCsv([["", "=1+1"]]).includes("'=1+1")); });
test("한글 엑셀이 CP949로 저장한 표도 읽는다", () => { const head = Buffer.from("b9f8c8a3", "hex"); assert.equal(new TextDecoder("euc-kr").decode(head), "번호"); assert.throws(() => readCsv(Buffer.concat([head, Buffer.from(",x\r\n1,2")])), /표에 없는 칸/); });
test("다 채운 줄만 세고, 덜 채운 줄과 못 알아본 말은 따로 알린다", () => {
  const t = [fill(list[0], "같음"), fill(list[1], "다름"), fill(list[2], "다름"), fill(list[3], "다름", ""), fill(list[4], "", "11:00~20:00"), fill(list[5], "비슷"), fill(list[0], "다름"), ...list.slice(6)], n = count(readCsv(Buffer.from(toCsv(t))));
  assert.deepEqual([n.same.length, n.diff.length, n.half.length, n.odd.length, n.twice.length, n.empty.length], [1, 2, 2, 1, 1, list.length - 6]);
  assert.match(word(n, "2026-12-20"), /사람이 확인한 3곳 가운데 2곳이 달랐어요/); assert.match(word(count(readCsv(Buffer.from(toCsv(list)))), "2026-12-20"), /아직 확인한 곳이 없어요/);
});
