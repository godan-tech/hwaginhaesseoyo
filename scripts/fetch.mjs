// GenRank.com API v2에서 새 주 자료를 받아 data/genrank.json을 고치고, 새 가게의 번호를 data/ids.json 뒤에 더한다.
//   GENRANK_API_KEY=… node scripts/fetch.mjs          새 주가 끝났을 때만 받는다
//   GENRANK_API_KEY=… node scripts/fetch.mjs --force  같은 주라도 다시 받는다
// 쓰는 경로: /runs, /regions, /questions/{slug}/results. 한 번에 12건쯤이고 분당 10건 안으로 띄어 부른다.
// 답 글은 저장하지 않는다. 받은 답을 바로 숫자로 바꿔 .cache/{주}/{동네}.json에 두고, 끊기면 거기서 잇는다.
import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AIS } from "../app/view.mjs";
import { cellOf, readHours } from "./said.mjs";
import { addIds, idsText } from "./ids.mjs";

const API = "https://www.genrank.com/api/v2", LEAF = "places-cafes", GAP = 6500;
export class Stop extends Error {}
// 답에 나온 이름 가운데 사람이 보고 정한 것. 거리·상품 이름이거나 어느 가게인지 알 수 없는 이름은 빼고, 표기만 다른 같은 가게는 합친다.
const SKIP = new Set(["세로수길-seoul-gangnam", "한옥찻집-인사동-seoul-jongno", "카페-종로시장-seoul-jongno", "안목해변-카페거리-gangneung", "제주투어패스-jeju"]);
const SAME = new Map([["곳-사천해변-gangneung", "곳-gangneung"], ["모이핀-moifin-yeosu", "모이핀-여수-카페-yeosu"]]);
const AI = [/claude|anthropic/i, /gpt|openai/i, /google.*overview|구글.*개요|ai.?overview/i, /naver.*brief|네이버.*브리핑/i, /naver.*tab|네이버.*탭/i, /gemini/i];
/** 응답의 models를 화면의 AI 순서(AIS)로 옮긴다. 하나라도 못 알아보면 멈춘다: 이름이 뒤바뀌면 숫자가 모두 틀린다. */
export function aiIndex(models) {
  const out = new Map();
  for (const m of models) {
    const hit = AI.map((re, i) => (re.test(m.name) ? i : -1)).filter((i) => i >= 0), i = hit.length === 1 ? hit[0] : -1;
    if (i < 0 || [...out.values()].includes(i)) throw new Stop(`모르는 AI예요: ${m.name} (${m.model_id}). scripts/fetch.mjs의 AI 표를 고쳐 주세요`);
    out.set(m.model_id, i);
  }
  if (out.size !== AIS.length) throw new Stop(`AI가 ${AIS.length}곳이 아니라 ${out.size}곳이에요. 화면의 AI 표도 함께 고쳐 주세요`);
  return out;
}

/** /questions/{slug}/results 응답 하나 → 동네 하나. old는 지난 자료(영업 신고와 자리는 거기서 잇는다) */
export function toRegion(res, old, slug, name) {
  const index = aiIndex(res.models), shops = new Map(), cells = Array(AIS.length).fill("-");
  for (const r of res.responses) {
    const by = index.get(r.model_id);
    if (by === undefined || r.status !== "ok" || !r.response_text) continue;
    cells[by] = cellOf(r.response_text);
    const named = (r.entities ?? []).filter((e) => (!e.role || e.role === "answer") && !SKIP.has(e.slug)).map((e) => { const main = SAME.get(e.slug) && res.entities?.find((x) => x.slug === SAME.get(e.slug)); return main ? { ...e, ...main } : e; }), hours = readHours(r.response_text, named);
    for (const e of named) {
      const s = shops.get(e.slug) ?? { key: e.id, slug: e.slug, name: e.name, ais: [], said: [] };
      if (!s.ais.includes(by)) s.ais.push(by);
      const h = hours.get(e.slug);
      if (h && !s.said.some((x) => x.by === by)) s.said.push({ by, rules: h.rules, off: h.off });
      shops.set(e.slug, s);
    }
  }
  if (!shops.size) throw new Stop(`${name}: 답에 가게가 하나도 없어요. 저장하지 않고 멈춰요`);
  // 네 주 동안 물은 답의 수: AI마다 가장 큰 trials를 더한다(가게 칸마다 같은 값이 되풀이된다)
  const four = res.cells_4w?.cells ?? [], tries = new Map();
  for (const c of four) tries.set(c.model_id, Math.max(tries.get(c.model_id) ?? 0, c.trials));
  const trials = [...tries.values()].reduce((a, b) => a + b, 0), before = new Map((old?.shops ?? []).map((s) => [s.id, s]));
  const list = [...shops.values()].map((s) => {
    const mentions = Math.max(s.ais.length, four.filter((c) => c.entity_id === s.key).reduce((a, c) => a + c.mentions, 0)), was = before.get(s.slug);
    s.ais.sort(); s.said.sort((a, b) => a.by - b.by);
    return { id: s.slug, entity: s.slug, name: s.name, leaves: [LEAF], mentions, trials: Math.max(trials, mentions), ais: s.ais, every: s.ais.filter((i) => four.some((c) => c.entity_id === s.key && index.get(c.model_id) === i && c.trials >= 4 && c.mentions >= c.trials)), said: s.said, fresh: mentions === s.ais.length, lat: was?.lat ?? null, lng: was?.lng ?? null, tel: null,
      permit: was?.permit ?? { status: "unchecked", on: null, looked: false }, rest: was?.rest ?? null, ...(was?.spot ? { spot: was.spot } : {}), ...(was?.zone ? { zone: was.zone } : {}) }; // looked:false = 인허가 자료와 아직 안 맞춰 봤다
  });
  const now = four.filter((c) => index.has(c.model_id) && c.mentions > 0);
  return { week: res.week_start, region: { slug, name, shops: list }, cells: cells.join(""), again: { names: now.length, once: now.filter((c) => c.mentions === 1).length, every: now.filter((c) => c.trials >= 4 && c.mentions >= c.trials).length, from: res.cells_4w?.from_week, to: res.cells_4w?.to_week } };
}

export async function run({ key, root, force = false, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log }) {
  if (!key) throw new Stop("GENRANK_API_KEY가 없어요. https://www.genrank.com/api-key 에서 받은 키를 환경변수로 넣어 주세요");
  const file = `${root}data/genrank.json`, d = JSON.parse(readFileSync(file, "utf8")), book = `${root}data/ids.json`; let calls = 0;
  if (!existsSync(book)) throw new Stop("data/ids.json이 없어요. 가게 번호를 새로 매기면 이미 보낸 답장이 다른 가게로 열려요. 저장소에서 되찾아 주세요");
  async function get(path) {
    for (let turn = 1; ; turn++) {
      if (calls++) await sleep(GAP);
      let r;
      try { r = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) }); }
      catch (e) { if (turn >= 3) throw new Stop(`${path}: 세 번 불러도 답이 없어요 (${e.name})`); await sleep(10000); continue; }
      if (r.ok) return { body: await r.json(), stale: r.headers.get("x-genrank-stale") };
      const err = await r.json().catch(() => ({})), wait = Number(r.headers.get("retry-after")) || err.retry_after_seconds || 60;
      if (err.code === "QUOTA_EXCEEDED") throw new Stop(`오늘이나 이번 달 한도를 다 썼어요. ${Math.ceil(wait / 60)}분 뒤에 다시 돌리면 받은 데부터 이어요`);
      if (![429, 500, 503].includes(r.status) || turn >= 3) throw new Stop(`${path}: ${r.status} ${err.code ?? ""}`);
      log(`${r.status} ${err.code ?? ""}: ${wait}초 기다려요`); await sleep(Math.min(wait, 300) * 1000);
    }
  }
  const { body: runs, stale } = await get("/runs?language=ko&scope=regional&weeks=4");
  const week = runs.runs.filter((r) => r.scope === "regional" && r.status === "completed").map((r) => r.week_start).sort().at(-1);
  if (stale) log(`/runs가 ${stale}에 만든 옛 답이에요`);
  if (!week) throw new Stop("끝난 지역 측정이 없어요");
  if (week < d.meta.week || (week === d.meta.week && !force)) { log(`새 주가 없어요. 지금 자료 ${d.meta.week}, 끝난 측정 ${week}`); return { changed: false, calls }; }

  const { body: places } = await get("/regions?language=ko");
  const lost = d.regions.filter((r) => !places.regions.find((x) => x.slug === r.slug)?.leaves.some((l) => l.key === LEAF));
  if (lost.length) throw new Stop(`카페 질문이 없어진 동네가 있어요: ${lost.map((r) => r.name).join(", ")}`);

  const cache = `${root}.cache/${week}/`, got = [];
  mkdirSync(cache, { recursive: true });
  for (const r of d.regions) {
    const kept = `${cache}${r.slug}.json`;
    if (!force && existsSync(kept)) { got.push(JSON.parse(readFileSync(kept, "utf8"))); log(`${r.name}: 받아 둔 것을 써요`); continue; }
    const { body } = await get(`/questions/${LEAF}--${r.slug}/results?language=ko`);
    if (body.week_start !== week) throw new Stop(`${r.name}: ${week} 대신 ${body.week_start} 자료가 왔어요. 주가 섞이지 않게 멈춰요`);
    const one = toRegion(body, d.all.find((x) => x.slug === r.slug), r.slug, r.name);
    writeFileSync(kept, JSON.stringify(one)); got.push(one);
    log(`${r.name}: 가게 ${one.region.shops.length}곳, 시간이 적힌 곳 ${one.region.shops.filter((s) => s.said.some((h) => h.rules.length)).length}곳`);
  }
  const sum = (k) => got.reduce((a, x) => a + x.again[k], 0), was = [...d.signal.regions.flatMap((r) => [...r.cells])].filter((c) => c !== "-"), n = (set) => was.filter((c) => set.includes(c)).length;
  const next = { ...d, meta: { ...d.meta, week, fetched: new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10) }, signal: { ...d.signal, week, regions: d.signal.regions.map((r) => ({ ...r, cells: got.find((g) => g.region.slug === r.slug).cells })),
    ...(Date.parse(week) - Date.parse(d.signal.week) === 7 * 864e5 ? { before: { week: d.signal.week, answers: was.length, ask: n("13"), phone: n("23") } } : { before: undefined }),
    again: { names: sum("names"), once: sum("once"), every: sum("every"), from: got[0].again.from, to: got[0].again.to } }, all: got.map((g) => g.region) };
  delete next.meta.one; // 빌드가 자료에서 다시 센다
  writeFileSync(`${book}.new`, idsText(addIds(JSON.parse(readFileSync(book, "utf8")), next.all))); renameSync(`${book}.new`, book); // 새 가게는 번호를 뒤에 더한다
  writeFileSync(`${file}.new`, JSON.stringify(next, null, 1) + "\n"); renameSync(`${file}.new`, file); // 다 받은 뒤 한 번에 바꾼다
  rmSync(`${root}.cache`, { recursive: true, force: true });
  log(`${d.meta.week} → ${week}. 이어서 node scripts/og.mjs, node scripts/build.mjs`);
  return { changed: true, calls };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run({ key: process.env.GENRANK_API_KEY, root: fileURLToPath(new URL("..", import.meta.url)), force: process.argv.includes("--force") })
    .catch((e) => { console.error(e instanceof Stop ? e.message : e); process.exit(1); });
}
