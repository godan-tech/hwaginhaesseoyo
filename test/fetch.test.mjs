// node --test  가짜 응답으로 받는 스크립트와 시간 읽기를 시험한다. 모양은 GenRank.com API v2 문서(2.13.1)의 QuestionResultsResponse를 따랐다.
// 이 스크립트를 진짜 키로 돌려 보지는 않았다. 가게 이름과 답 글은 모두 지어낸 것이다.
import test from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { run, Stop, aiIndex } from "../scripts/fetch.mjs";
import { cellOf, readHours } from "../scripts/said.mjs";
import { at, hoursText } from "../app/view.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const shop = (name) => ({ id: `id-${name}`, slug: `${name.replaceAll(" ", "-")}-x`, name });
const [A, B] = [shop("가짜상회 카페"), shop("없는다방")];
const read = (text, list = [A, B]) => Object.fromEntries([...readHours(text, list)].map(([k, v]) => [k, hoursText(v)]));

for (const [name, text, want, list] of [
  ["한 줄에 적힌 매일 시간", "1. **가짜상회 카페**: 조용한 곳. 매일 11:00~22:00", { [A.slug]: "매일 11:00~22:00" }],
  ["평일과 주말", "**없는다방**\n- 영업시간: 평일 08:00~24:00, 주말 11:00~23:30", { [B.slug]: "평일 08:00~24:00, 주말 11:00~23:30" }],
  ["우리말 시각과 쉬는 요일", "- 없는다방\n  - 오전 10시부터 오후 9시 반까지, 매주 화요일 휴무", { [B.slug]: "10:00~21:30, 화 휴무" }],
  ["정오부터 자정까지", "- 없는다방: 정오~자정", { [B.slug]: "12:00~24:00" }],
  ["표의 한 줄", "| 없는다방 | 토·일요일 09:00 - 18:00 | 창가 |", { [B.slug]: "주말 09:00~18:00" }],
  ["자정 넘김", "가짜상회 카페: 매일 11:00~익일 01:00", { [A.slug]: "매일 11:00~다음 날 01:00" }],
  ["24시간", "가짜상회 카페: 24시간 운영", { [A.slug]: "00:00~24:00" }],
  ["요일이 없으면 any", "가짜상회 카페: 11:00–21:00 영업", { [A.slug]: "11:00~21:00" }],
  ["쉬는 요일만", "없는다방: 월요일 휴무", { [B.slug]: "월 휴무" }],
  ["마지막 주문은 닫는 시간이 아님", "없는다방: 매일 10:00~22:00 (라스트오더 21:30)", { [B.slug]: "매일 10:00~22:00" }],
  ["한 줄에 두 가게면 안 읽음", "가짜상회 카페와 없는다방은 매일 11:00~22:00", {}],
  ["다른 시간 둘이면 버림", "없는다방: 매일 10:00~22:00\n없는다방은 매일 11:00~20:00이에요", {}],
  ["11시~10시는 짐작하지 않음", "없는다방: 매일 11시~10시", {}],
  ["브레이크타임만 적힘", "없는다방: 브레이크타임 15:00~17:00", {}],
  ["걸어서 5~10분은 시간이 아님", "없는다방: 역에서 5~10분, 1~2층, 6,000~8,000원", {}],
  ["공통 안내는 가게 시간이 아님", "1. **없는다방**: 창가 자리\n\n참고: 대부분 매일 10:00~22:00에 열어요", {}],
  ["모르는 가게의 표 줄은 앞 가게 것이 아님", "| 없는다방 | 넓어요 |\n| 처음보는집 | 24시간 운영 |", {}],
  ["모르는 가게의 다음 항목도 아님", "* 없는다방은 조용해요\n* 처음보는집은 24시간 운영해요", {}],
  ["요일부터 요일까지", "없는다방: 수요일부터 월요일까지 12:00~21:00", { [B.slug]: "월·수·목·금·토·일 12:00~21:00" }],
  ["닫는 시간만 다른 요일", "없는다방: 월~일 11:30~22:00 영업(금·토는 23시 마감)", { [B.slug]: "월·화·수·목·일 11:30~22:00, 금·토 11:30~23:00" }],
  ["앞의 여는 시간을 잇는 요일", "없는다방 (일·월·수·목 10:30~21:00, 금·토 ~22:00)", { [B.slug]: "월·수·목·일 10:30~21:00, 금·토 10:30~22:00" }],
  ["같은 문장의 정기휴무", "없는다방: 오전 11시부터 오후 6시까지 운영하며 월요일이 정기휴무입니다", { [B.slug]: "11:00~18:00, 월 휴무" }],
  ["이름 속 '매일'은 요일이 아님", "**매일 다방**: 평일 12:00~21:00", { "매일-다방-x": "평일 12:00~21:00" }, [shop("매일 다방")]],
  ["이름이 겹치면 긴 이름만", "**곳간 카페**: 매일 09:00~18:00", { "곳간-카페-x": "매일 09:00~18:00" }, [shop("곳간 카페"), shop("곳")]],
]) test(`시간 읽기: ${name}`, () => assert.deepEqual(read(text, list), want));
test("읽은 시간이 화면 판정과 맞는다", () => { const h = readHours("없는다방: 평일 08:00~22:00", [B]).get(B.slug); assert.equal(at(h, 2, "19:00"), "open"); assert.equal(at(h, 2, "22:00"), "shut"); assert.equal(at(h, 0, "19:00"), "none"); });
test("답 하나를 네 가지로", () => { const no = ["02", "000", "0000"].join("-"); assert.deepEqual(["분위기가 좋아요", "방문 전에 영업시간을 확인하세요", `문의 ${no}`, `가기 전 전화로 확인하세요 ${no}`].map(cellOf), ["0", "1", "2", "3"]); });

const NAMES = ["Claude Haiku", "GPT mini", "Google AI Overviews", "Naver AI Briefing", "Naver AI Tab", "Gemini Flash"], models = NAMES.map((name, i) => ({ model_id: `m${i}`, name }));
test("모르는 AI가 오면 멈춘다", () => assert.throws(() => aiIndex([...models.slice(0, 5), { model_id: "z", name: "새 AI" }]), Stop));

const WEEK = "2026-12-27", old = JSON.parse(readFileSync(`${root}data/genrank.json`, "utf8"));
function answers(slug, week = WEEK) {
  const keep = old.all.find((r) => r.slug === slug).shops[0], a = { id: "e1", slug: keep.id, name: keep.name, rank: 1, role: "answer" }, b = { id: "e2", slug: `새로생긴집-${slug}`, name: "새로생긴집", rank: 2, role: "answer" };
  return { question: { id: "q", slug: `places-cafes--${slug}`, text: "카페 추천해 줘", status: "active" }, week_start: week, methodology_version: "4.4", models,
    responses: models.map((m, i) => ({ model_id: m.model_id, week_start: week, status: i === 5 ? "empty" : "ok", response_text: i === 5 ? "" : `1. **${a.name}**: 매일 10:00~22:00\n2. **${b.name}**: 넓어요\n방문 전 영업시간을 확인하세요`, entities: i === 5 ? [] : i === 0 ? [a, b] : [a], citations: [] })),
    cells_4w: { from_week: "2026-12-06", to_week: week, cells: [...models.map((m, i) => ({ model_id: m.model_id, trials: 4, mentions: i === 5 ? 1 : 4, entity_id: "e1" })), { model_id: "m0", trials: 4, mentions: 1, entity_id: "e2" }] }, entities: [a, b], meta: {} };
}
function setup({ week = WEEK, status = "completed", hook = () => null } = {}) {
  const dir = `${mkdtempSync(`${tmpdir()}/checked-`)}/`, seen = [], waits = []; mkdirSync(`${dir}data`); for (const f of ["genrank.json", "ids.json"]) cpSync(`${root}data/${f}`, `${dir}data/${f}`);
  const reply = (body, code = 200, headers = {}) => new Response(JSON.stringify(body), { status: code, headers });
  const fetch = async (url, o) => {
    const u = new URL(url), p = u.pathname.replace("/api/v2", ""); seen.push(p + u.search); assert.equal(o.headers.Authorization, "Bearer grk_TEST"); assert.equal(u.searchParams.get("language"), "ko");
    const h = hook(p, seen.length, reply); if (h) return h;
    if (p === "/runs") return reply({ runs: [{ week_start: week, scope: "regional", status }, { week_start: "2026-12-20", scope: "regional", status: "completed" }] });
    if (p === "/regions") return reply({ regions: old.regions.map((r) => ({ slug: r.slug, leaves: [{ key: "places-cafes", published: true }] })) });
    return reply(answers(p.match(/--(.+)\/results$/)[1]));
  };
  return { dir, seen, waits, go: () => run({ key: "grk_TEST", root: dir, fetch, sleep: async (ms) => waits.push(ms), log: () => {} }), data: () => JSON.parse(readFileSync(`${dir}data/genrank.json`, "utf8")) };
}
test("새 주를 받아 자료 모양으로 바꾼다", async () => {
  const t = setup(), r = await t.go(), d = t.data();
  assert.deepEqual(r, { changed: true, calls: 12 }); assert.ok(t.waits.every((x) => x >= 6000), "분당 10건을 넘지 않게 띄운다"); assert.equal(t.waits.length, 11);
  assert.equal(d.meta.week, WEEK); assert.equal(d.all.length, 10); const [a, b] = d.all[0].shops, was = old.all[0].shops[0];
  assert.deepEqual(Object.keys(a), Object.keys(was)); assert.deepEqual(a.permit, was.permit); assert.deepEqual([a.mentions, a.trials, a.ais, a.said.length, a.fresh], [21, 24, [0, 1, 2, 3, 4], 5, false]);
  assert.deepEqual([b.fresh, b.mentions, b.permit.looked, b.said], [true, 1, false, []]); assert.equal(d.signal.regions[0].cells, "11111-"); assert.equal(d.signal.before.week, "2026-12-20"); assert.deepEqual([d.signal.again.names, d.signal.again.once, d.signal.again.every], [70, 20, 50]);
  assert.ok(!JSON.stringify(d).includes("넓어요"), "답 글은 저장하지 않는다"); assert.ok(!existsSync(`${t.dir}.cache`));
});
test("새 주가 없으면 한 번만 부르고 멈춘다", async () => { const t = setup({ week: "2026-12-20" }); assert.deepEqual(await t.go(), { changed: false, calls: 1 }); assert.deepEqual(t.data(), old); });
test("아직 재는 중이면 옛 자료를 둔다", async () => { const t = setup({ status: "running" }); assert.equal((await t.go()).changed, false); assert.deepEqual(t.data(), old); });
test("분당 한도에 걸리면 알려 준 만큼 기다린다", async () => { const t = setup({ hook: (p, n, reply) => (n === 4 ? reply({ error: "x", code: "RATE_LIMITED" }, 429, { "Retry-After": "23" }) : null) }); assert.equal((await t.go()).calls, 13); assert.ok(t.waits.includes(23000)); });
test("하루 한도를 다 쓰면 멈추고, 다음에 받은 데부터 잇는다", async () => {
  let full = true; const t = setup({ hook: (p, n, reply) => (full && n === 8 ? reply({ code: "QUOTA_EXCEEDED" }, 429, { "Retry-After": "3600" }) : null) });
  await assert.rejects(t.go(), /한도를 다 썼어요/); assert.deepEqual(t.data(), old); full = false; const n = t.seen.length; await t.go(); assert.equal(t.seen.length - n, 2 + 5); assert.equal(t.data().meta.week, WEEK);
});
test("다른 주가 섞여 오면 저장하지 않는다", async () => { const t = setup({ hook: (p, n, reply) => (p.includes("jeju") ? reply(answers("jeju", "2026-12-20")) : null) }); await assert.rejects(t.go(), /주가 섞이지 않게/); assert.deepEqual(t.data(), old); });
test("키가 틀리면 다시 부르지 않고, 말에 키를 적지 않는다", async () => { const t = setup({ hook: (p, n, reply) => reply({ code: "UNAUTHORIZED" }, 401) }); await assert.rejects(t.go(), (e) => e instanceof Stop && /401/.test(e.message) && !e.message.includes("grk_")); assert.equal(t.seen.length, 1); });
test("키가 없으면 부르지 않는다", async () => { await assert.rejects(run({ key: "", root }), /GENRANK_API_KEY/); });
