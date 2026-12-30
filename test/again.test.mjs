// node --test  다시 찾아온 날: 묵은 답을 언제 알리는지, 새 답과 견주는지. 원본 링크와 README의 디자인 표가 코드와 같은지도 본다.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { agoWord, board, changeWord, demoShop, hung, isOld, message, sameDate, seenOf, slip, start, unseal } from "../app/view.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), read = (p) => readFileSync(root + p, "utf8"), built = existsSync(`${root}site/a`);
const x = { date: "2026-12-30", time: "19:00" }, seen = { on: "2026-12-29", at: "14:10", by: "map", last: "21:00" }, at = (d, h, m = 0) => new Date(2026, 11, d, h, m);
const shop = demoShop(JSON.parse(read("data/demo.json"))), open = (s) => ({ ...unseal(s, shop, "19:00", "2026-12-30"), past: false });

test("약속 날이고 어제까지 본 답일 때만 다시 보라고 한다", () => {
  assert.ok(isOld(seen, x, at(30, 11))); assert.ok(isOld({ on: "2026-12-27", at: "09:00" }, x, at(30, 0, 1)));
  for (const [why, s, now] of [["오늘 봄", { on: "2026-12-30", at: "09:00" }, at(30, 18)], ["방금 봄", { on: "2026-12-29", at: "23:50" }, at(30, 0, 10)], ["시각 지남", seen, at(30, 19)], ["전날", seen, at(29, 20)], ["지난 약속", seen, at(31, 9)], ["본 적 없음", null, at(30, 11)], ["지금을 모름", seen, undefined]]) assert.ok(!isOld(s, x, now), why);
});
test("확인한 날을 어제, 오늘, 날짜로 부른다. 해를 넘겨도 맞다", () => { assert.deepEqual([agoWord("2026-12-30", "2026-12-30"), agoWord("2026-12-29", "2026-12-30"), agoWord("2026-12-27", "2026-12-30"), agoWord("2026-12-31", "2027-01-01")], ["오늘", "어제", "12/27", "어제"]); assert.equal(unseal("m-1231-1410--0-n", { id: "x" }, "19:00", "2027-01-01").on, "2026-12-31"); });
test("받은 답장이 묵었으면 확인한 때와 지도 단추가 맨 앞에 온다", () => {
  const v = (memo, now) => slip(memo, { ...x, n: 0 }, { slug: "jeju", name: "제주" }, { week: "2026-12-20" }, { choice: { ok: [], out: [] }, today: "2026-12-30", keeps: true, now });
  const h = v(open("m-1229-1410-21:00-0-o"), at(30, 11)); assert.match(h, /어제 14:10에 본 답이에요/); assert.ok(h.indexOf('data-a="recheck"') < h.indexOf('id="say"')); assert.equal(h.match(/class="b go"/g).length, 1);
  assert.match(v(open("m-1229-1410--0-n"), at(30, 11)), /어제 14:10에는 못 찾은 답이에요/);
  for (const [s, now] of [["m-1229-1410--0-x", at(30, 11)], ["m-1230-0900-21:00-0-o", at(30, 11)], ["m-1229-1410-21:00-0-o", at(30, 20)]]) assert.ok(!v(open(s), now).includes("recheck"), s);
});
test("걸어 둔 약속은 묵은 것만 앞으로 나온다", () => {
  const item = { id: "직접-커피집", name: "커피집", region: "jeju", kind: "cafe", n: 0, ...x }, say = (y, now) => { const b = board([{ ...item, ...y }], `2026-12-${now.getDate()}`, now); return [b.up[0]?.state ?? "past", hung(b, { regions: [{ slug: "jeju", name: "제주" }] }).replace(/<\/?span[^>]*>/g, "").replace(/\u00a0/g, " ")]; };
  let [s, h] = say({ checked: seen }, at(30, 11)); assert.equal(s, "day"); assert.match(h, /오늘 약속이 있어요[\s\S]*어제 14:10에 본 답이에요\. 가기 전에/); assert.match(h, /data-check="[^"]+" href="https:\/\/map\.kakao\.com/);
  [s, h] = say({ told: { ...seen, k: "o" } }, at(30, 11)); assert.equal(s, "day"); assert.match(h, /보낸 사람이 본 답/);
  [s, h] = say({}, at(30, 11)); assert.equal(s, "day"); assert.match(h, /아직 확인 전/);
  for (const [y, now, want] of [[{ checked: seen }, at(30, 20), "early"], [{ checked: { ...seen, on: "2026-12-30" } }, at(30, 18), "done"], [{ checked: seen }, at(29, 20), "early"], [{ checked: seen }, at(31, 9), "past"]]) { const [got, html] = say(y, now); assert.equal(got, want); assert.ok(!html.includes("한 번 더 볼까요")); }
});
test("새 답이 예전 답과 같은지, 무엇이 바뀌었는지 말한다", () => {
  const p = { k: "o", ...seen }, w = (memo, q = p) => changeWord(q, memo, "2026-12-30").replace(/<\/?span[^>]*>/g, ""), now = { ...start(shop), at: "11:20", last: "21:00" };
  assert.match(w({ ...now, open: true }), /예전 답\(어제 14:10\)과 같아요/); assert.match(w({ ...now, open: true, last: "20:00" }), /닫는 시간이 바뀌었어요.*21:00 → 이번: 20:00/); assert.match(w({ ...now, shut: true }), /답이 바뀌었어요.*연대요 → 이번: 안 열어요/); assert.equal(w(now), ""); assert.equal(changeWord(null, { ...now, open: true }, "2026-12-30"), "");
  assert.match(changeWord({ k: "x", on: "2026-12-30", at: "11:05", got: true }, open("m-1229-1410-21:00-0-o"), "2026-12-30"), /이보다 나중에 확인한 답/);
});
test("같은 가게, 같은 날, 같은 시각의 다른 답장하고만 견준다", () => {
  const me = { no: 335, date: "2026-12-30", got: "m-1230-1105--0-x" }, a = "/a/1900-o/#335.261230.m12291410.2100.00", got = (l, y = me) => sameDate(l, "/", y, "19:00");
  assert.deepEqual(got([a]), { k: "o", on: "2026-12-29", at: "14:10", last: "21:00", got: true }); assert.equal(got([a, "/a/1900-o/#335.261230.m12300900.2100.00"]).at, "09:00");
  for (const l of [[], ["/a/1930-o/#335.261230.m12291410.2100.00"], ["/a/1900-o/#336.261230.m12291410.2100.00"], ["/a/1900-o/#335.261231.m12291410.2100.00"], ["/a/1900-x/#335.261230.m12301105.0.00"], ["/a/1900-o/", "x", 3, null]]) assert.equal(got(l), null, String(l));
  assert.equal(seenOf(open("m-1229-1410--0-x")).k, "x");
});
test("AI가 적은 시간이 있는 줄마다 GenRank.com 원본 링크가 있다", { skip: !built && "빌드한 뒤에 본다" }, () => {
  const data = JSON.parse(read("data/genrank.json")), link = /<a [^>]*href="https:\/\/www\.genrank\.com\/ko-kr\/[^"]+"/; let shops = 0, rows = 0;
  for (const r of data.all) { const list = read(`site/r/${r.slug}/index.html`).split('id="more">')[1].split("</ul>")[0].split("<li>").slice(1); assert.equal(list.length, r.shops.length); for (const li of list) { assert.match(li, link); rows++; } }
  for (const d of readdirSync(`${root}site/s`)) { const h = read(`site/s/${d}/index.html`).split("<script")[0] + read(`site/s/${d}/index.html`).split('id="more">')[1]; for (const [, li] of h.matchAll(/<li class="ai">(.*?)<\/li>/g)) if (li.includes("답에는")) assert.match(li, link, d); for (const [, dd] of h.matchAll(/<dd>(추천,.*?)<\/dd>/g)) assert.match(dd, link, d); shops++; }
  assert.deepEqual([shops, rows], [381, 381]); const diff = read("site/index.html").split('class="diff"')[1].split("</details>")[0].split("<li>").slice(1); assert.equal(diff.length, JSON.parse(read("data/differed.json")).shops.length); for (const li of diff) assert.match(li, link);
});
test("README의 색, 명암비, 글자 크기, 모서리 값이 style.css와 같다", () => {
  const css = read("app/style.css"), md = read("README.md"), token = Object.fromEntries([...css.matchAll(/--(\w+):(#[0-9a-f]{6}|\d+px|[\d.]+rem)/g)].map((m) => [m[1], m[2].endsWith("rem") ? `${parseFloat(m[2]) * 16}px` : m[2]]));
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [m, n] = [lum(a), lum(b)].sort((p, q) => q - p); return ((m + .05) / (n + .05)).toFixed(2); };
  let n = 0; for (const [, a, b, r] of md.matchAll(/\| `(#[0-9a-f]{6})` \/ `(#[0-9a-f]{6})` \| ([\d.]+) \|/g)) { assert.equal(r, ratio(a, b), `${a}/${b}`); assert.ok(r >= 4.5 && css.includes(a === "#ffffff" ? "#fff" : a), a); n++; } assert.ok(n >= 8);
  for (const [, name, v] of md.matchAll(/`--(\w+)` `?(#[0-9a-f]{6}|\d+px)/g)) assert.equal(token[name], v, name);
  for (const k of ["f1", "f2", "f3", "f4", "f5", "f6", "r1", "r2", "r3", "blue", "deep", "navy", "ink", "dim", "lime"]) assert.ok(md.includes(`\`--${k}\``), k);
});
test("줄바꿈 묶음은 화면에만 있고 복사되는 글은 그대로다", () => {
  const plain = (h) => h.replace(/<[^>]+>/g, "").replace(/[\u00a0\s]+/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").trim(), alt = { name: "아마열걸 커피(예시 가게)", why: "구글 AI 개요 답에는 23:00까지라고 적혀 있어요 (예시)", where: "약 400m" };
  for (const name of ["소나", "WHO'S WHO MUMU Bakery", "그랜드 머큐어 임피리얼 팰리스 서울 강남 카페 델마르", "베이커리 나무 (Bakery Namu)"]) for (const [k, a] of [["m-1229-1410-21:00-1-o"], ["i-1229-1410--0-o"], ["m-1229-1410--0-x", alt], ["t-1229-1410--0-x"], ["b-1229-1410--0-n", alt]]) {
    const memo = { ...unseal(k, { ...shop, name, demo: false, own: true }, "19:00", "2026-12-30"), past: false }, text = message(memo, { day: "오늘", time: "저녁 7시", n: 2, alt: a }); assert.ok(!/[\u00a0<]/.test(text), text);
    const html = slip(memo, { ...x, n: 2 }, { slug: "jeju", name: "제주" }, { week: "2026-12-20" }, { choice: { ok: [], out: [] }, today: "2026-12-30", keeps: true }), say = html.split('id="say">')[1].split("</div></div>")[0].split("</div>").map(plain);
    if (!a) assert.deepEqual(say.filter(Boolean), text.split("\n").map((l) => l.replace(/ +/g, " ").trim()), name);
  }
});
