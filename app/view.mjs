// 판정과 화면 조각. 빌드(Node)와 브라우저가 같이 쓴다.
// 두 자리 사이의 직선거리(미터)
function meters(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371000;
}

// 쉬는 날 글("매주 월요일, 명절 당일 휴무")을 읽어 날짜와 맞춰 본다.
// 읽어 내지 못한 글은 억지로 풀지 않고 "모름"으로 둔다.
const DOW = "일월화수목금토";
const dowName = (d) => DOW[d] + "요일";

// 2027년 1~3월 공휴일: 한국천문연구원 2027년 자료. 다음 분기는 여기에 더한다.
const HOLIDAYS = {
  "2026-12-25": { name: "성탄절" },
  "2027-01-01": { name: "신정" },
  "2027-02-06": { name: "설날 연휴", lunar: true },
  "2027-02-07": { name: "설날", lunar: true },
  "2027-02-08": { name: "설날 연휴", lunar: true },
  "2027-02-09": { name: "설날 대체공휴일" },
  "2027-03-01": { name: "삼일절" },
};

function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const NTH = { 첫: 1, 둘: 2, 셋: 3, 넷: 4, 다섯: 5 };

function parseRest(text) {
  const t = String(text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const out = { text: t, days: [], nth: [], biweekly: false, holiday: false, lunar: false, always: false };
  if (/연중\s*무휴|휴무\s*없음|무휴/.test(t)) out.always = true;
  if (/공휴일/.test(t)) out.holiday = true;
  if (/명절|설날|설\s*[,·/및]|추석/.test(t)) out.lunar = true;
  if (/격주/.test(t)) out.biweekly = true;
  for (const m of t.matchAll(/(첫|둘|셋|넷|다섯)째/g)) out.nth.push(NTH[m[1]]);
  for (const m of t.matchAll(/([1-5])\s*(?:째)?\s*[,·.]\s*([1-5])\s*(?:째)?\s*주/g)) out.nth.push(+m[1], +m[2]);
  // "월요일", "월, 화요일", "토·일요일", "월~수요일", "주말", "평일"
  for (const m of t.matchAll(/([일월화수목금토](?:\s*[,·/&~\-]\s*[일월화수목금토])*)\s*요일/g)) {
    const range = m[1].match(/([일월화수목금토])\s*[~\-]\s*([일월화수목금토])/);
    if (range) {
      let a = DOW.indexOf(range[1]);
      const b = DOW.indexOf(range[2]);
      for (let i = 0; i < 7; i++) { out.days.push(a); if (a === b) break; a = (a + 1) % 7; }
    } else for (const c of m[1]) if (DOW.includes(c)) out.days.push(DOW.indexOf(c));
  }
  if (/주말/.test(t)) out.days.push(6, 0);
  out.days = [...new Set(out.days)];
  out.nth = [...new Set(out.nth)];
  const read = out.always || out.days.length || out.holiday || out.lunar;
  return read ? out : { ...out, unread: true };
}

// 그 날 쉬는지: "closed" 쉰다고 적힘 / "not-listed" 쉬는 날로 적혀 있지 않음 / "unknown"
function restOn(rest, dateStr) {
  if (!rest || rest.unread) return { state: "unknown" };
  const d = parseDate(dateStr);
  const h = HOLIDAYS[dateStr];
  if (h && rest.holiday) return { state: "closed", why: `${h.name}(공휴일)에 쉬어요` };
  if (h?.lunar && rest.lunar) return { state: "closed", why: `${h.name}에 쉬어요` };
  if (rest.days.includes(d.getDay())) {
    const nth = Math.ceil(d.getDate() / 7);
    if (rest.nth.length && !rest.nth.includes(nth)) return { state: "not-listed" };
    if (rest.biweekly) return { state: "closed", why: `격주로 ${dowName(d.getDay())}에 쉬어서 뺐어요` };
    return { state: "closed", why: `${dowName(d.getDay())}은 쉬는 날이에요` };
  }
  return { state: "not-listed" };
}

// AI가 적은 영업시간을 날짜와 시각에 대 본다. 화면과 빌드가 같이 쓴다. 읽는 일은 said.mjs가 한다.
const AIS = ["Claude", "GPT", "구글 AI 개요", "네이버 AI 브리핑", "네이버 AI 탭", "Gemini"];
// 그 요일 그 시각에 연다고 적혔나: open 연다 · shut 안 연다 · none 적힌 것이 없다
function at(hours, day, time) {
  if (!hours) return "none";
  if (hours.off?.includes(day)) return "shut";
  const [h, m] = time.split(":").map(Number), t = h * 60 + m;
  const late = hours.rules.find((r) => r.close > 1440 && r.days.includes((day + 6) % 7) && t < r.close - 1440);
  if (late) return "open";
  const r = hours.rules.find((x) => x.days.includes(day));
  if (!r) return "none";
  if (r.open !== null && t < r.open) return "shut";
  if (r.close !== null && t >= r.close) return "shut";
  return r.close === null ? "none" : "open";
}

const hhmm = (m) => `${m >= 1470 ? "다음 날 " : ""}${String(Math.floor((m >= 1470 ? m - 1440 : m) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const D = "일월화수목금토";
const dayText = (d) => { const k = d.join(""); return k === "0123456" ? "매일" : k === "12345" ? "평일" : k === "06" ? "주말" : [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => D[x]).join("·"); };
const hoursText = (h) => h.note ?? [h.rules.map((r) => `${r.any ? "" : dayText(r.days) + " "}${r.open === null ? "" : hhmm(r.open)}~${r.close === null ? "" : hhmm(r.close)}`).join(", "), h.off?.length ? `${dayText(h.off)} 휴무` : ""].filter(Boolean).join(", ") + (h.place ? ` (${h.place})` : "");

// 이번 주 AI 답 전체에서: 부른 가게 수, 여닫는 시간이 하나라도 적힌 가게 수, AI 둘 이상이 추천한 가게 수(many), 둘 이상이 시간을 적어 서로 맞춰 볼 수 있는 수(two), 요일을 안 적은 수(noday), AI마다 몇 번 부르고 몇 번 적었나
// "시간이 적힌 곳"은 여는 시간과 닫는 시간이 다 적힌 곳만 센다. 여는 시간만 적힌 곳(from), 특정한 날의 시간만 적힌 곳(day), 쉬는 요일만 적힌 곳은 따로 둔다.
const told = (h) => h.rules.some((r) => r.open !== null && r.close !== null), isTold = (s) => s.said.some(told);
function silence(regions) {
  const all = regions.flatMap((r) => r.shops).filter((s) => s.ais?.length);
  const many = all.filter((s) => s.ais.length > 1);
  const rest = all.filter((s) => !isTold(s));
  return { from: rest.filter((s) => s.said.some((h) => h.rules.length)).length, day: rest.filter((s) => s.said.some((h) => h.note)).length, shops: all.length, many: many.length, manyTold: many.filter(isTold).length, solo: all.filter((s) => isTold(s) && s.ais.length > 1 && new Set(s.said.filter(told).map((h) => h.by)).size === 1).length, told: all.filter((s) => s.said.some(told)).length, two: all.filter((s) => new Set(s.said.filter(told).map((h) => h.by)).size > 1).length, noday: all.filter((s) => s.said.some(told) && s.said.filter(told).every((h) => !h.off?.length && h.rules.every((r) => r.any))).length, fresh: all.filter((s) => s.fresh).length, by: AIS.map((name, i) => ({ name, named: all.filter((s) => s.ais.includes(i)).length, told: all.filter((s) => s.said.some((h) => h.by === i && told(h))).length })) };
}

// 팻말에 걸 시간이 없을 때 물음표 대신 적는 말. 자료에 있는 만큼만 말한다. part: 다른 요일의 시간은 적혀 있다
function unsaid({ said = [], ais = [] }, day) {
  const from = said.flatMap((h) => h.rules).find((x) => x.days.includes(day) && x.close === null);
  if (from) return { t: `${hhmm(from.open)}부터` };
  if (said.some((h) => h.rules.length)) return { t: `${DOW[day]}요일은 안 적힘`, part: true };
  if (said.some((h) => h.note)) return { t: "특정한 날만 적힘" };
  if (said.some((h) => h.off?.length)) return { t: "쉬는 요일만 적힘" };
  return { t: ais.length ? `AI ${ais.length}곳 추천, 시간 없음` : "시간 없음", long: ais.length > 1 ? `AI ${ais.length}곳이 추천했지만 시간은 아무도 안 적었어요` : ais.length ? "AI 한 곳이 추천했고 시간은 안 적었어요" : "적힌 시간이 없어요" };
}
// 그 날짜 그 시각에 대해 AI 답이 뭐라고 적었나: open 연다 · shut 안 연다 · none 안 적었다. 여러 AI가 다르게 적었으면 split.
function says(shop, date, time) {
  const [y, m, d] = date.split("-").map(Number), day = new Date(y, m - 1, d).getDay();
  const all = (shop.said ?? []).map((h) => ({ h, k: at(h, day, time) })).filter((x) => x.k !== "none");
  if (!all.length) return { k: "none", ...unsaid(shop, day) };
  const { h, k } = all[0], [hh, mm] = time.split(":").map(Number), now = hh * 60 + mm;
  if (all.some((x) => x.k !== k)) return { k: "split", t: "AI마다 달라요", h };
  const r = h.rules.find((x) => x.days.includes(day));
  if (k === "open") return { k, t: r?.close === 1440 && r.open === 0 ? "24시간" : r ? `${hhmm(r.close)}까지` : "새벽까지", close: r && r.close < 1470 && !(r.open === 0 && r.close === 1440) ? hhmm(r.close) : null, h };
  return { k, t: !r || h.off?.includes(day) ? "쉬는 날" : r.open !== null && now < r.open ? `${hhmm(r.open)}에 열어요` : `${hhmm(r.close)}에 닫아요`, h };
}

// 확인 한 통의 규칙. 화면과 빌드가 같이 쓴다.




const KINDS = {
  cafe: { name: "카페", leaves: ["places-cafes"] },
  meal: { name: "밥집", leaves: ["places-dining", "places-dining-korean", "places-dining-japanese", "places-dining-chinese", "places-dining-western"] },
};
const OUT = { closed: "폐업 신고가 있어요", paused: "휴업 신고가 있어요", missing: "영업 신고 자료에서 못 찾았어요", ambiguous: "같은 이름이 여럿이라 못 정했어요", unsure: "영업 신고를 확정하지 못했어요" };

// ok는 "문을 연다"가 아니라 "확인해 볼 만하다"는 뜻이다.
function screen(shop, date) {
  const st = shop.permit?.status ?? "missing";
  // unchecked: 신고 자료를 아직 안 맞춰 본 가게. 빼지 않고, 화면에 안 봤다고 적는다.
  if (!["open", "unchecked"].includes(st)) return { ok: false, code: st in OUT ? st : "missing", why: OUT[st] ?? OUT.missing };
  const r = restOn(shop.rest, date);
  return r.state === "closed" ? { ok: false, code: "rest", why: r.why } : { ok: true };
}

function choices(shops, { kind, date, time = "19:00" }) {
  const called = shops.filter((s) => s.leaves.some((l) => KINDS[kind].leaves.includes(l)));
  const ok = [], out = [];
  for (const s of called) { const a = screen(s, date); a.ok ? ok.push({ ...s, says: says(s, date, time) }) : out.push({ shop: s, ...a }); }
  // 시간이 적힌 가게를 먼저, 그 안에서는 AI 답에 자주 나온 순서
  const told = (s) => +!!s.said?.some((h) => h.rules.length);
  ok.sort((a, b) => told(b) - told(a) || b.mentions - a.mentions || a.name.localeCompare(b.name, "ko"));
  return { called: called.length, ok, out };
}

// 대신 갈 곳. 약속 시각에 안 열거나 모를 때 고를 수 있는 곳을 나란히 보여 준다. 하나를 대신 골라 주지 않는다.
// 남기는 규칙: 같은 동네에서 이번 주에 AI가 추천했고, 그 요일 그 시각에 연다고, 닫을 때까지 한 시간 이상 남는다고 AI가 적은 곳.
//   자리를 둘 다 알면 직선 5km 안. 제주는 제주시와 서귀포시를 섞지 않는다.
// 차례: 거리를 알면 가까운 곳부터, 모르는 곳은 그 뒤에 약속 날과 가게마다 다르게 섞는다. 추천 수나 나온 횟수는 차례에 쓰지 않는다.
const FAR = 5000, LEFT = 60, SHOW = 3;
const mix = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
// 두 가게의 직선거리. guess: 이름만으로 찾은 자리(spot: "name")가 끼어 있어 다른 지점일 수 있다
const apart = (a, b) => ({ far: b.far ?? (a.lat != null && b.lat != null ? meters(a, b) : null), guess: b.far == null && (a.spot === "name" || b.spot === "name") });
function near5(from, s, other) {
  const { far, guess } = apart(from, s);
  if (far === 0 && !guess) return null; // 자리가 똑같으면 이름만 다른 같은 가게로 본다
  if (far !== null && far > FAR && !other) return guess ? { far: null, guess: false } : null; // 짐작한 자리로는 멀다고 빼지 않고 거리만 안 적는다
  return { far: far === 0 ? null : far, guess: far ? guess : false };
}
function spares(from, pool, { date, time }, tried = []) {
  const [y, mo, d] = date.split("-").map(Number), day = new Date(y, mo - 1, d).getDay(), [h, m] = time.split(":").map(Number), now = h * 60 + m;
  const open = (pool ?? []).filter((s) => s.id !== from.id && !tried.includes(s.id) && s.ais?.length).flatMap((s) => {
    const w = says(s, date, time);
    return w.k === "open" && w.h.rules.some((x) => x.days.includes(day) && x.close !== null && now >= (x.open ?? 0) && now + LEFT <= x.close) ? [{ s, w }] : [];
  });
  const other = (s) => !!(from.zone && s.zone && from.zone !== s.zone);
  const pickOut = (far) => open.filter(({ s }) => other(s) === far).flatMap(({ s, w }) => { const n = near5(from, s, far); return n ? [{ shop: s, says: w, ...n, other: far, zone: s.zone && (far || (n.far === null && from.zone === s.zone)) ? s.zone : null, key: mix(`${date}|${from.id}|${s.id}`) }] : []; })
    .sort((a, b) => (a.far ?? 1e9) - (b.far ?? 1e9) || a.key - b.key);
  const here = pickOut(false); return here.length ? here : pickOut(true); // 같은 시에 하나도 없을 때만 다른 시를, 그렇다고 밝혀서 보여 준다
}
const farWord = (m) => `약 ${m < 950 ? `${Math.max(1, Math.round(m / 100)) * 100}m` : `${(m / 1000).toFixed(1)}km`}`;
const farLine = ({ far, zone, guess, other }) => [other ? `다른 시(${zone})` : far === null && zone ? `같은 ${zone}` : "", far !== null ? `${farWord(far)}${guess ? ", 이름으로 찾은 자리" : ""}` : "거리는 모름"].filter(Boolean).join(", ");
// AI가 적은 시간과 그것을 적은 AI. GenRank.com은 AI 답을 모은 곳이지 이 가게를 추천한 곳이 아니라서 따로 적는다.
const saysWord = (w) => (w?.k === "open" ? `${AIS[w.h.by]} 답에는 ${w.t}${w.t.endsWith("까지") ? "라고" : "이라고"} 적혀 있어요` : "지금 모은 AI 답에는 그 시각의 시간이 없어요");
// 받은 답장에서도 보낸 사람이 본 것과 같은 말이 나오게 한다
function around(from, s) { const other = !!(from.zone && s.zone && from.zone !== s.zone), n = near5(from, s, other) ?? { far: null, guess: false }; return { ...n, other, zone: s.zone && (other || (n.far === null && from.zone === s.zone)) ? s.zone : null }; }
// 사람이 고른 곳(memo.alt = id)만 답장에 넣는다. 받은 답장(got)은 보낸 사람이 넣은 곳을 보여 준다.
function spare(memo, o, pool) {
  if (!memo || memo.end || !(memo.shut || memo.stuck)) return { list: [], alt: null };
  if (memo.got) { const s = memo.alt?.shop; return { list: [], alt: s ? { shop: s, says: says(s, o.date, o.time), ...around(memo.now, s) } : null }; }
  const list = spares(memo.zone ? { ...memo.now, zone: memo.zone } : memo.now, pool, o, memo.log.map((l) => l.id));
  return { list, alt: list.find((x) => x.shop.id === memo.alt) ?? null };
}
// 연다고 했을 때, AI가 적은 닫는 시간이 지도에서 본 것과 다를 때만 견줄 것이 있다
function differs(memo, w) {
  if (!memo?.open || memo.now.demo) return false;
  if (w.k === "shut") return true;
  return w.k === "open" && !!w.close && (memo.last ? memo.last !== w.close : byHow(memo.how) === "map" && memo.by === "map" && !memo.got);
}
// 답장에 함께 적을 것: 고른 곳 하나, 지도와 다른 AI의 시간
function extra(memo, o, pool, week) {
  const { list, alt } = spare(memo, o, pool), w = memo?.now.said?.length ? says(memo.now, o.date, o.time) : null, from = `GenRank.com이 ${short(week)}에 모은 AI 답`;
  return { list, alt: alt && { ...alt, name: labelOf(alt.shop), why: `${saysWord(alt.says)} (${alt.shop.demo ? "예시" : from})`, where: farLine(alt) }, ref: w && differs(memo, w) ? `참고: ${AIS[w.h.by]} 답에는 ${hoursText(w.h)} (${from})` : null };
}

// 지도에서 찾을 이름. "Daelim Changgo (대림창고)"처럼 한글이 괄호 안에만 있으면 그 한글로 찾는다.
const KO = /[가-힣]/;
function mapName(name) {
  const out = name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  if (KO.test(out)) return { full: name, bare: out };
  const ko = [...name.matchAll(/\(([^)]*)\)/g)].map((x) => x[1].trim()).find((x) => KO.test(x));
  return { full: ko ?? name, bare: ko ?? (out || name) };
}
// 어느 가게나 지도에서 먼저 본다. 공공 자료에 번호가 있는 가게(12/24 자료로 열에 넷)는 전화도 걸 수 있다.
// "동네 + 이름"으로 안 나오는 가게는 동네 말을 빼면 나올 때가 있어서 again을 둔다. 지도에는 검색 주소로 보내기만 하고, 지도의 내용은 가져오지 않는다.
// 이번 주 목록에 없는 가게. 직접 친 이름이거나, 걸어 둔 뒤 다음 주에 빠진 가게다. 지도 확인과 답장은 똑같이 된다.
const TYPED = "직접-";
const own = (id, region) => ({ id, name: id.replace(TYPED, "").replace(new RegExp(`-${region}(-\\d+)?$`), "").replace(id.startsWith(TYPED) ? /$^/ : /-/g, " ").slice(0, 40), leaves: ["places-cafes"], mentions: 0, trials: 0, ais: [], said: [], lat: null, lng: null, permit: { status: "unchecked" }, own: true });
function way(shop, regionName, town = "") {
  const tel = String(shop.tel ?? "").replace(/[^\d+]/g, ""), nm = mapName(shop.name);
  const find = (q) => `https://map.kakao.com/link/search/${encodeURIComponent(q)}`;
  // 이름 전체로 안 나온 곳은 "강남 까치화방"처럼 동네 한 낱말과 이름 첫 낱말로 찾으면 나왔다(12/24에 본 67곳).
  // 직접 친 가게는 어느 동네인지 모르므로 보고 있던 동네를 붙이지 않고, 사람이 적어 준 동네만 붙인다.
  const typed = shop.id?.startsWith(TYPED), first = nm.bare.split(" ")[0], brief = typed ? `${town} ${first.length > 2 ? first : nm.bare}`.trim() : nm.bare.includes(" ") && first.length > 2 ? `${regionName.split(" ").at(-1)} ${first}` : nm.bare;
  return {
    map: find(typed ? `${town} ${shop.name}`.trim() : `${regionName} ${nm.full}`), again: find(brief),
    tel: /^(0\d{8,11}|1\d{7}|\+82\d{8,11})$/.test(tel) ? { href: `tel:${tel}`, label: shop.tel } : null,
  };
}

function dayWord(date, today = ymd(new Date())) {
  const gap = Math.round((parseDate(date) - parseDate(today)) / 864e5);
  if (gap === 0) return "오늘";
  if (gap === 1) return "내일";
  const d = parseDate(date);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

// 지난 날을 부르는 말. 확인한 때는 늘 날짜나 어제·오늘과 시각으로 적는다.
const agoWord = (on, today) => { const gap = Math.round((parseDate(today) - parseDate(on)) / 864e5); return gap === 0 ? "오늘" : gap === 1 ? "어제" : `${+on.slice(5, 7)}/${+on.slice(8)}`; };
// 오늘 약속인데 확인은 어제까지 한 것. 자정 앞뒤로 방금 본 답은 세 시간이 지나야 묵은 것으로 보고, 약속 시각이 지났으면 묻지 않는다.
const OLD = 3;
function isOld(seen, { date, time }, now) {
  if (!seen?.on || !seen.at || !now || date !== ymd(now) || seen.on >= date) return false;
  const t = parseDate(date), s = parseDate(seen.on); t.setMinutes(mins(time)); s.setMinutes(mins(seen.at));
  return now < t && now - s >= OLD * 36e5;
}
const seenOf = (memo) => ({ k: memo.open ? "o" : memo.shut ? "x" : "n", on: memo.on, at: memo.at, last: memo.last });
const oldWord = (p, today, who = "") => (p.k === "n" ? `${agoWord(p.on, today)} ${p.at}에는 ${who}못 찾은 답이에요.` : `${agoWord(p.on, today)} ${p.at}에 ${who}본 답이에요.`);
const oldAsk = (p) => (p.k === "n" ? "가기 전에 지도를 한 번 더 볼까요?" : "가기 전에 한 번 더 볼까요?");
// 새 답이 예전 답과 같은지. prev.got은 전에 받은 다른 답장, 아니면 다시 보기 전의 답이다.
function changeWord(p, memo, today) {
  if (!p) return "";
  const k = memo.open ? "o" : memo.shut ? "x" : memo.stuck ? "n" : null, when = `${agoWord(p.on, today)} ${p.at}`; if (!k) return "";
  if (p.got && memo.on && `${p.on} ${p.at}` > `${memo.on} ${memo.at}`) return `<b>이보다 나중에 확인한 답을 받은 적이 있어요.</b> <span class="u">${when}: ${ANSWERS[p.k]}</span>`;
  const from = `${p.got ? "전에 받은 답" : "예전 답"}(${when})`;
  if (p.k !== k) return `<b>답이 바뀌었어요.</b> <span class="u">${from}: ${ANSWERS[p.k]}</span> <span class="u">→ 이번: ${ANSWERS[k]}</span>`;
  return k === "o" && p.last && memo.last && p.last !== memo.last ? `<b>닫는 시간이 바뀌었어요.</b> <span class="u">${from}: ${esc(p.last)}</span> <span class="u">→ 이번: ${esc(memo.last)}</span>` : `${from}과 같아요.`;
}
// 이 기기에서 연 답장 가운데 같은 가게, 같은 약속의 다른 답. 가장 나중에 확인한 것 하나를 준다.
function sameDate(list, base, x, time) {
  const who = (y) => (y.demo ? `e${y.code ?? ""}` : y.name ? `${y.region}/${y.name}` : y.no), out = [];
  for (const key of list) {
    const m = /^a\/(\d\d)(\d\d)-([oxn])\/#(.+)$/.exec(String(key).startsWith(base) ? key.slice(base.length) : ""), y = m && unshare(m[4], m[3]);
    if (!y || `${m[1]}:${m[2]}` !== time || y.date !== x.date || who(y) !== who(x) || y.got === x.got) continue;
    const memo = unseal(y.got, { id: "x" }, time, y.date); if (memo) out.push({ ...seenOf(memo), got: true });
  }
  return out.sort((a, b) => `${b.on} ${b.at}`.localeCompare(`${a.on} ${a.at}`))[0] ?? null;
}

// "19:30" → 저녁 7시 반. 큰 문장에는 때를 뺀 hourWord를 쓴다.
function hourWord(time) { const [h, m] = time.split(":").map(Number); return `${h > 12 ? h - 12 : h}시${m ? " 반" : ""}`; }
function timeWord(time) { const h = +time.slice(0, 2); return `${h < 12 ? "오전" : h === 12 ? "낮" : h < 18 ? "오후" : h < 21 ? "저녁" : "밤"} ${hourWord(time)}`; }

// 몇 명인지는 처음에 묻지 않는다. 안 고르면 0이고, 그때는 그냥 "자리"라고 쓴다.
// 뒤집힌 팻말에 적는 말. 글자가 길면 그만큼 작게 쓴다.
function yesWord(time) { const text = `${hourWord(time).replace(" ", "")} 영업`; return { text, size: `${Math.min(1, 3.5 / (text.length * .72)).toFixed(2)}em` }; }
const seatWord = (n) => (n ? `${n}명 자리` : "자리");
function questions({ day, time, n }) {
  return { open: `${day} ${time}에 문 여나요?`, seat: `${n ? `${n}명 ` : ""}앉을 자리 있을까요?`, last: "마지막 주문은 몇 시예요?" };
}
// 지도에서 눈으로 찾을 것. 자리는 지도에 안 나와서 전화로만 알 수 있다.
function looks({ day, time, n }) {
  return { open: `${day} ${time}에 영업 중인지`, last: "몇 시까지 하는지", seat: `${n ? `${n}명 ` : ""}앉을 자리가 있는지` };
}

// 사람이 적은 동네나 역 이름이 우리가 자료를 가진 열 동네 가운데 어디인지 읽는다. 같은 이름이 다른 시에도 있으면 짐작하지 않고 묻는다(ask).
// SURE는 한 곳뿐인 말, SAME은 같은 이름이 또 있는 말이다. [동네, 말, 제주의 시]
const SURE = [
  ["seoul-gangnam", "강남(?!동|대(?!로))|역삼|논현역|신사역|압구정|청담|코엑스(?!마곡)"], ["seoul-mapo", "마포|홍대|연남|망원|합정역|상수역|상수동|성산[12]?동|성산대교"], ["seoul-seongdong", "성수(?!면|기)|뚝섬|서울숲"],
  ["seoul-jongno", "종로|안국|익선|북촌한옥|북촌로|서촌|광화문|삼청"], ["busan-haeundae", "해운대|마린시티|센텀(?!병원)|달맞이(?!공원|봉)"], ["busan-seomyeon", "서면역|전포"],
  ["jeonju", "전주"], ["gangneung", "강릉|안목해변|경포"], ["yeosu", "여수(?!동)|돌산(?!마을)"], ["jeju", "제주(?!시)"],
  ["jeju", "제주시|애월|한림읍|한림공원|한림항|협재|함덕|구좌|월정리(?!역)|북촌리", "제주시"], ["jeju", "서귀포|성산읍|성산포|성산항|성산일출봉|중문|표선|남원읍|안덕계곡", "서귀포시"],
];
// twice: 이 시 안에 또 다른 같은 이름이 있어서, 시를 적어도 여전히 묻는다
const SAME = [
  { re: "성산(?![12]?동|읍|포|항|일출|대교|구|면)", to: { "seoul-mapo": "서울 마포 성산동", jeju: "제주 성산읍", gangneung: "강릉 성산면" }, zone: "서귀포시" }, { re: "성산면", to: { gangneung: "강릉 성산면" } },
  { re: "북촌(?!한옥|로|리)", to: { "seoul-jongno": "서울 종로 북촌", jeju: "제주 북촌리" }, zone: "제주시" },
  { re: "서교동", to: { "seoul-mapo": "서울 마포 서교동", yeosu: "여수 서교동" } },
  { re: "논현(?!역)", to: { "seoul-gangnam": "서울 강남 논현동" } }, { re: "신사동", to: { "seoul-gangnam": "서울 강남 신사동" }, twice: true }, { re: "가로수길", to: { "seoul-gangnam": "서울 강남 가로수길" } },
  { re: "합정(?!역)", to: { "seoul-mapo": "서울 마포 합정동" } }, { re: "인사동", to: { "seoul-jongno": "서울 종로 인사동" } }, { re: "서면(?!역)", to: { "busan-seomyeon": "부산 서면" } },
  { re: "한림(?!읍|공원|항|대|병원|성심)", to: { jeju: "제주 한림읍" }, zone: "제주시" }, { re: "안덕(?!계곡|원)", to: { jeju: "제주 안덕면" }, zone: "서귀포시" }, { re: "남원(?!읍|시)", to: { jeju: "제주 남원읍" }, zone: "서귀포시" },
];
const CITY = { 서울: "seoul-", 부산: "busan-" }, PARTS = { "seoul-gangnam": "서울 강남", "seoul-mapo": "서울 마포", "seoul-seongdong": "서울 성수", "seoul-jongno": "서울 종로", "busan-haeundae": "부산 해운대", "busan-seomyeon": "부산 서면" };
// 자료가 없는 시·군·구. 이 말이 같이 적혀 있으면 같은 이름의 다른 곳이다
const AWAY = "인천|대구|대전|광주|울산|세종|경기|충북|충남|경북|경남|수원|성남|용인|고양|부천|안산|안양|남양주|화성|평택|의정부|시흥|파주|김포|광명|군포|하남|오산|이천|안성|양주|구리|포천|의왕|여주|동두천|과천|가평|양평|연천|춘천|원주|동해|태백|속초|삼척|홍천|횡성|영월|평창|정선|철원|화천|양구|인제|고성|양양|청주|충주|제천|보은|옥천|영동|진천|괴산|음성|단양|천안|공주|보령|아산|서산|논산|계룡|당진|금산|부여|서천|청양|홍성|예산|태안|군산|익산|정읍|남원시|김제|완주|진안|무주|장수|임실|순창|고창|부안|목포|순천|나주|광양|담양|곡성|구례|고흥|보성|화순|장흥|강진|해남|영암|무안|함평|영광|장성|완도|진도|신안|포항|경주|김천|안동|구미|영주|영천|상주|문경|경산|의성|청송|영양|영덕|청도|고령|성주|칠곡|예천|봉화|울진|울릉|창원|진주|통영|사천|김해|밀양|거제|양산|의령|함안|창녕|남해|하동|산청|함양|거창|합천|은평|관악|마곡";
const UNITS = [...SURE.map(([slug, re, zone]) => ({ re: new RegExp(`(?:${re})`, "y"), slug, zone })), ...SAME.map((x) => ({ ...x, re: new RegExp(`(?:${x.re})`, "y") })), ...Object.entries(CITY).map(([w, city]) => ({ re: new RegExp(`${w}(?!숲)`, "y"), city })), { re: new RegExp(`(?:${AWAY})`, "y"), away: true }];
const TAIL = /^(?:특별자치도|특별자치시|특별시|광역시|[시도군구읍면동역])/, OWNGU = /^(?:강남|마포|성동|종로|해운대|부산진|진|완산|덕진)구$/;
// 낱말 하나를 앞에서부터 읽는다. "강서면"의 '서면'처럼 낱말 가운데에 든 것은 읽지 않는다.
function word(t, name) {
  const got = []; let i = 0;
  for (;;) {
    const u = UNITS.map((x) => { x.re.lastIndex = i; const m = x.re.exec(t); return m && { ...x, w: m[0], end: i + m[0].length }; }).filter(Boolean).sort((a, b) => b.end - a.end)[0];
    if (!u) break;
    const tail = TAIL.exec(t.slice(u.end))?.[0] ?? ""; i = u.end + tail.length; got.push({ ...u, w: u.w + tail });
  }
  if (!got.length) return /[가-힣]구$/.test(t) && !/(?:입|가)구$/.test(t) && !OWNGU.test(t) && !name ? [{ away: true }] : [];
  // 가게 이름에서는 낱말이 동네 이름으로 끝나거나 '동·역'까지 적힌 것만 동네로 본다. "강릉커피"는 가게 이름이다.
  const rest = t.slice(i);
  return name && rest && !/^(?:입구|입구역|대로|\d*가)?(?:본|직영|\d+호)?점?$/.test(rest) && !/[동역]$/.test(got.at(-1).w) ? [] : got;
}
/** 적힌 말 → { slug, zone, word } 한 곳 · { ask: [{ slug, label, zone }], word, same } 물어야 함 · null 모름. name: 가게 이름에서 읽는다 */
function placeOf(text, name = false) {
  const all = String(text ?? "").normalize("NFC").split(/[\s,()·/]+/).filter(Boolean), end = (t) => { for (let i = 1; i < t.length - 2; i++) { const g = word(t.slice(i), true); if (g.length && !g.some((x) => x.city)) return g; } return []; };
  if (/대(?:학교)?\s*중문/.test(String(text))) return null; // 대학 앞 '중문'은 제주가 아니다
  // 이름에 "연남점"처럼 지점이 적혀 있으면 그것만 본다. "제주국수 홍대점"은 홍대에 있다.
  const shops = name ? all.filter((t) => /점$/.test(t) && t.length > 2) : [], branch = shops.flatMap((t) => { const g = word(t, true); return g.length ? g : end(t); });
  const got = branch.length ? branch : all.flatMap((t) => word(t, name)); if (!got.length || got.some((x) => x.away)) return null;
  const city = got.find((x) => x.city)?.city, inCity = (slug) => !city || slug.startsWith(city), sure = new Map();
  for (const x of got) if (x.slug && inCity(x.slug)) sure.set(x.slug, { slug: x.slug, zone: sure.get(x.slug)?.zone ?? x.zone, word: sure.has(x.slug) && !x.zone ? sure.get(x.slug).word : x.w });
  const zoneFor = (x, slug) => (slug === "jeju" ? x.zone : undefined);
  for (const x of got.filter((y) => y.to)) {
    const opts = Object.keys(x.to).filter(inCity), hit = opts.filter((k) => sure.has(k));
    if (hit.length === 1) { const s = sure.get(hit[0]); s.zone ??= zoneFor(x, hit[0]); continue; }
    if (sure.size || !opts.length) continue; // 다른 동네가 분명히 적혀 있으면 그쪽을 따른다
    if (city && opts.length === 1 && !x.twice) return { slug: opts[0], zone: zoneFor(x, opts[0]), word: x.w };
    return { ask: opts.map((slug) => ({ slug, label: x.to[slug], zone: zoneFor(x, slug) })), word: x.w, same: true };
  }
  if (sure.size === 1) return [...sure.values()][0];
  if (sure.size) return { ask: [...sure.values()].map((s) => ({ slug: s.slug, label: s.word, zone: s.zone })), word: [...sure.values()].map((s) => s.word).join(", ") };
  if (city && !name && got.every((x) => x.city)) return { ask: Object.keys(PARTS).filter(inCity).map((slug) => ({ slug, label: PARTS[slug] })), word: got[0].w, part: true }; // 시만 적었다
  return null;
}

// 메모 한 장의 상태. log는 안 된 가게, now는 지금 물어보는 가게, missed는 이 가게에서 답을 못 얻은 방법(map·again·tel).
// 세 갈래로만 끝난다: open 확인됨 · stuck 확인 안 됨 · (shut·full) 못 가니 다음 가게.
// 확인한 방법: src는 화면의 근거 줄, note는 답장의 괄호 안, did는 받은 친구에게 하는 말, by는 목록의 말
const BY = {
  map: { chip: "지도", src: "지도에 적힌 영업시간 기준", note: "지도에 적힌 영업시간", did: "지도에서 보고", by: "지도로" },
  tel: { chip: "전화", src: "전화로 물어봤어요", note: "전화", did: "전화로 물어보고", by: "전화로" },
  post: { chip: "가게 글", src: "가게가 올린 글 기준", note: "가게가 올린 글", did: "가게가 올린 글을 보고", by: "가게 글로" },
  me: { src: "내가 확인", note: "내가 확인", did: "직접 확인하고", by: "직접" },
};
const byHow = (how) => (how === "tel" || how === "me" ? how : "map"); // map·again·town은 모두 지도를 연 것이다
const start = (shop) => ({ now: shop, asked: false, by: null, how: null, missed: [], stuck: false, shut: false, open: false, seat: false, last: null, at: null, log: [], end: false });

function answer(memo, what, { pool, at, value, by, o, to }) {
  const m = { ...memo };
  if (what === "ask") return { ...m, asked: true, stuck: false, shut: false, how: by, by: byHow(by), ...(value ? { town: value } : {}) };
  if (what === "by") return value in BY ? { ...m, by: value } : m;
  if (what === "open") return { ...m, open: true, at, last: value ?? null };
  // 잘못 눌렀을 때 같은 질문으로 돌아간다. 확인한 것은 지우고 다시 답하게 한다.
  if (what === "redo") return { ...m, alt: undefined, page: 0, by: byHow(m.how), asked: true, open: false, stuck: false, shut: false, seat: false, last: null, missed: m.missed.filter((x) => x !== m.how) };
  // 안 연다고 확인했다. 그대로 알릴지, 다음 가게로 바꿀지는 사람이 고른다.
  if (what === "shut") return { ...m, asked: false, shut: true, at };
  if (what === "alt") return { ...m, alt: m.alt === value ? undefined : value }; // 대신 갈 곳을 고른다. 고른 것을 다시 누르면 뺀다
  if (what === "more") return { ...m, page: (m.page ?? 0) + 1 };
  if (what === "go") { const s = pool?.find((x) => x.id === to); return s ? { ...start(s), log: m.log } : m; } // 자리가 없대서 다른 곳을 고름
  if (what === "seat") return { ...m, seat: true };
  if (what === "last") return { ...m, last: value };
  // 답을 못 얻었다고 가게를 버리지 않는다. 남은 방법, 다음 가게, "확인 안 됨"으로 보내기 가운데 사람이 고른다.
  if (what === "none") return { ...m, asked: false, stuck: true, at, missed: [...new Set([...m.missed, m.how])] };
  // shut 쉰다 · full 자리가 없다 · next 확인 못 해서 다음으로
  const log = [...m.log, { id: m.now.id, name: labelOf(m.now), why: what !== "next" ? what : m.shut ? "shut" : "none", at: m.at ?? at, by: m.by, missed: m.missed }];
  const s = what === "next" ? pool?.find((x) => x.id === to) : null; // 자리가 없으면(full) 다음 곳은 사람이 고른다
  return s ? { ...start(s), log } : { ...m, log, end: true, open: false, stuck: false, shut: false };
}

function missWord(missed) {
  const tel = missed.includes("tel"), map = missed.some((x) => x !== "tel");
  return map && tel ? "지도에 시간이 안 나오고 전화도 안 받아요" : tel ? "전화를 안 받아요" : "지도에 영업시간이 안 나와요";
}
const lastWord = (by, last) => (by === "tel" ? `마지막 주문 ${last}` : `${last}까지`);

// 화면에서만 쓰는 줄바꿈. 복사되는 글과 주소는 건드리지 않는다. 문장, 쉼표, 여는 괄호에서 끊은 덩어리를 통째로 다음 줄로 내린다.
// 다섯 글자가 안 되는 덩어리는 앞말에 붙이고, 덩어리의 마지막 짧은 말도 앞말과 붙여 마지막 줄에 혼자 남지 않게 한다.
const NB = "\u00a0", bare = (w) => w.replace(/\s/g, "").length;
const tie = (t) => { const i = t.lastIndexOf(" "); return i > 0 && bare(t.slice(i)) <= 5 && bare(t.slice(t.lastIndexOf(" ", i - 1) + 1)) <= 12 ? t.slice(0, i) + NB + t.slice(i + 1) : t; };
function bits(text) {
  const out = [];
  for (const x of String(text).replace(/([.?!,:]|답에는) +/g, "$1\n").replace(/ +\(/g, "\n(").split("\n").filter(Boolean)) if (out.length && bare(x) <= (x[0] === "(" ? 8 : 5)) out[out.length - 1] += NB + x; else out.push(x);
  return out.map(tie);
}
const lines2 = (list) => list.map((x) => `<span class="u">${esc(x)}</span>`).join(" ");
// 끝의 두 낱말("영업시간, 14:10)")은 떨어뜨리지 않는다
const pair = (t) => { const w = t.split(" "); return [...w.slice(0, -2), w.slice(-2).join(NB)].map(esc).join(" "); };
const br = (text) => lines2(bits(text));
// 확인한 것과 못 한 것을 나란히 적는다. 못 한 것을 빼고 보내면 확인한 것처럼 읽힌다.
// 화면에 보이는 답장과 복사되는 글이 같도록 한 줄씩 여기서만 만든다: k 상태, head 앞말, fill 채워지는 말, tail 근거.
const altLines = (alt, head) => [{ k: "alt", head, fill: alt.name }, { head: `${alt.why}. ${alt.where[0] === "약" ? `직선거리 ${alt.where}` : alt.where}.` }, { k: "no", head: "이곳도 아직 확인 전이에요." }];
function reply(memo, { day, time, n, alt, ref }) {
  if (!memo.open && !memo.stuck && !memo.shut) return [];
  const lines = memo.log.map((l) => ({ head: `${l.name}: ${l.why === "none" ? missWord(l.missed) : l.why === "full" ? `${seatWord(n)}가 없대요` : `${day} ${time}에 안 열어요`}` }));
  if (memo.shut) return [...lines, { head: `${day} ${time} ${labelOf(memo.now)}, 그 시간엔 안 열어요.`, bits: [`${day} ${time}`, `${labelOf(memo.now)},`, tie("그 시간엔 안 열어요.")] }, { head: `${{ map: "지도에 적힌 영업시간에서 봤어요", tel: "전화로 물어봤어요", post: "가게가 올린 글에서 봤어요", me: "내가 확인했어요" }[memo.by]} (${memo.at})` }, ...(alt ? altLines(alt, "여기는 어때요: ") : [{ head: "다른 곳으로 정해요." }])];
  if (!memo.open) return [...lines, { head: `${day} ${time} ${labelOf(memo.now)}, 아직 확인이 안 됐어요.`, bits: [`${day} ${time}`, `${labelOf(memo.now)},`, tie("아직 확인이 안 됐어요.")] }, { k: "no", head: `${missWord(memo.missed)} (${memo.at})` }, ...(alt ? altLines(alt, "안 열면 여기는 어때요: ") : [{ head: "가기 전에 한 번 더 확인해야 해요." }])];
  const map = memo.by !== "tel"; // 전화가 아니면 그날 갑자기 쉬는지, 마지막 주문이 언제인지 모른다
  // 본 것은 "지금 열려 있다"가 아니라 "영업시간에 약속 시각이 들어 있다"이다. 닫는 시간을 봐도 마지막 주문은 모른다.
  const yes = [`${time}에 연대요`, memo.last && lastWord(memo.by, memo.last), memo.seat && `${seatWord(n)}${map ? "(전화)" : ""}`].filter(Boolean);
  // 지도의 요일별 시간은 그날 갑자기 쉬는지를 말해 주지 않는다. 그래서 지도로 봤으면 임시휴무를 늘 모르는 쪽에 둔다.
  const no = [map && "임시휴무", (map || !memo.last) && "마지막 주문", !memo.seat && seatWord(n)].filter(Boolean);
  return [...lines, { head: `${day} ${time} ${labelOf(memo.now)}에서 봐요.`, bits: [`${day} ${time}`, tie(`${labelOf(memo.now)}에서 봐요.`)] }, { k: "yes", head: "확인했어요. ", fill: yes.join(", "), tail: ` (${BY[memo.by].note}, ${memo.at})` }, ...(no.length ? [{ k: "no", head: "아직 몰라요: ", fill: no.join(", ") }] : []), ...(ref ? [{ head: ref }] : [])];
}
function message(memo, { url, ...when }) {
  const lines = reply(memo, when).map((l) => l.head + (l.fill ?? "") + (l.tail ?? ""));
  return (lines.length && url ? [...lines, url] : lines).join("\n");
}

// 답장 주소에 확인한 결과를 함께 적는다. 받은 친구도 같은 답을 본다. 예: m-1224-0816-22:00-0-o (o 연다, x 안 연다, n 모른다)
const HOW = { m: ["map"], t: ["tel"], b: ["map", "tel"] }, CODE = { map: "m", tel: "t", post: "p", me: "i" };
function seal(memo, on) {
  const k = memo?.open ? "o" : memo?.shut ? "x" : memo?.stuck ? "n" : null;
  if (!k || !memo.at) return null;
  const by = k !== "n" ? CODE[memo.by] : !memo.missed.includes("tel") ? "m" : memo.missed.length > 1 ? "b" : "t";
  return [by, on.slice(5).replace("-", ""), memo.at.replace(":", ""), (k === "o" && memo.last) || "", memo.seat ? 1 : 0, k].join("-");
}
function unseal(text, shop, time, date) {
  const m = /^([mtbpi])-(0[1-9]|1[0-2])([0-2]\d|3[01])-([01]\d|2[0-3])([0-5]\d)-(|새벽|\d\d:[0-5]\d)-([01])-([oxn])$/.exec(text ?? "");
  if (!m || !shop || (/^\d/.test(m[6]) && (m[6] > "24:00" || m[6] <= time))) return null;
  // 확인한 날은 진짜 있는 날이고 약속 날보다 늦을 수 없다(해를 넘기는 약속은 달만 보면 거꾸로라 그대로 둔다)
  const y = +(date ?? "2026").slice(0, 4), on = new Date(y, m[2] - 1, +m[3]);
  if (on.getDate() !== +m[3] || (date && `${m[2]}-${m[3]}` > date.slice(5) && +m[2] - +date.slice(5, 7) < 6)) return null;
  const k = m[8], by = Object.keys(CODE).find((x) => CODE[x] === m[1]) ?? "map"; if (k === "n" && !HOW[m[1]]) return null;
  return { ...start(shop), asked: k !== "n", by, how: by, at: `${m[4]}:${m[5]}`, open: k === "o", shut: k === "x", stuck: k === "n", missed: k === "n" ? HOW[m[1]] : [], last: m[6] || null, seat: m[7] === "1", on: ymd(date && m[2] - +date.slice(5, 7) >= 6 ? new Date(y - 1, m[2] - 1, +m[3]) : on), got: `${+m[2]}/${+m[3]}` };
}

// 단톡방에 붙이는 짧은 답장 주소. 시각과 답은 길(a/1900-o/)에, 나머지는 # 뒤에 점으로 나눠 적는다. 번호는 data/ids.json에 적힌 고정 번호다.
// 예: a/1900-o/#335.261229.m12291410.2200.00 = 335번 가게, 12/29 약속, 12/29 14:10에 지도로 확인, 22:00까지, 자리는 모름.
// 목록에 없는 가게는 번호 대신 r동네번호.이름(base64url)을 적는다. 그림은 길만 보고 정해지므로 친구가 여는 화면과 답이 어긋나지 않는다.
const ANSWERS = { o: "연대요", x: "안 열어요", n: "아직 몰라요" };
const sharePath = (time, k) => `a/${time.replace(":", "")}-${k}/`;
const toB64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromB64(s) {
  try {
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
    return raw.replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim().slice(0, 40) || null; // 안 보이는 글자와 줄바꿈은 뺀다
  } catch { return null; }
}
// 시연용 가상 가게(data/demo.json). 실제 자료, 번호표, 숫자 집계, 이름 찾기에는 들어가지 않고 주소에는 번호 대신 e를 적는다.
const DEMO = "예시-가게", DEMO2 = "예시-대안", CODES = "fgh", TAG = "예시 가게";
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const demoShop = (d) => ({ id: DEMO, name: d.name, demo: true, own: true, leaves: ["places-cafes"], mentions: 0, trials: 0, ais: [], said: [{ by: -1, rules: [{ days: [0, 1, 2, 3, 4, 5, 6], open: mins(d.open), close: mins(d.close) }], off: [] }], lat: null, lng: null, permit: { status: "unchecked" } });
// 예시 가게의 대안도 지어낸 가게다. 추천 수와 횟수도 예시 값이고, 화면마다 '예시'를 붙인다.
const demoSpares = (d) => d.alts.map((a, i) => ({ ...demoShop(a), id: `${DEMO2}${i + 1}`, code: CODES[i], far: a.far, ais: a.ais, said: [{ ...demoShop(a).said[0], by: a.ais[0] }] }));
const labelOf = (s) => (s.demo ? `${s.name}(${TAG})` : s.name);
function share({ demo, code, no, name, region, date, time, n, alt }, sealed) {
  const [by, on, at, last, seat, k] = sealed.split("-");
  const who = demo ? code ?? "e" : Number.isInteger(no) ? no : `r${region}.${toB64(name.slice(0, 40))}`;
  return `${sharePath(time, k)}#${[who, date.slice(2).replaceAll("-", ""), by + on + at, last === "새벽" ? "late" : last.replace(":", "") || "0", `${seat}${n || 0}`, ...(alt !== undefined && k !== "o" ? [alt] : [])].join(".")}`;
}
// 정해진 꼴이 아니면 null. 여기서 나온 이름은 화면에 넣을 때 다른 글자와 똑같이 esc를 거친다.
function unshare(text, k) {
  const m = /^(?:([e-h])|(\d{1,6})|r(\d{1,3})\.([\w-]{2,200}))\.(\d\d)(\d\d)(\d\d)\.([mtbpi])(\d{4})(\d{4})\.(0|late|\d{4})\.([01])(0|[1-68]|10)(?:\.(\d{1,6}|[f-h]))?$/.exec(text ?? "");
  if (!m || !(k in ANSWERS) || (k === "o" && m[14]) || (k !== "o" && m[11] !== "0")) return null;
  const date = `20${m[5]}-${m[6]}-${m[7]}`, name = m[4] ? fromB64(m[4]) : null;
  if (ymd(parseDate(date)) !== date || (m[4] && !name)) return null;
  const last = { 0: "", late: "새벽" }[m[11]] ?? `${m[11].slice(0, 2)}:${m[11].slice(2)}`;
  return { ...(m[1] ? { demo: true, ...(m[1] !== "e" ? { code: m[1] } : {}) } : name ? { name, region: +m[3] } : { no: +m[2] }), date, n: +m[13], got: [m[8], m[9], m[10], last, m[12], k].join("-"), ...(m[14] ? { alt: /\d/.test(m[14]) ? +m[14] : m[14] } : {}) };
}

// 지도 앱에 다녀오는 사이 화면이 다시 떠도 이어지게, 적던 메모를 그날 하루만 저장한다.
const pack = (memo, state, on) => ({ on, state: { ...state }, memo: { ...memo, now: memo.now.id } });
function unpack(v, shops, on) {
  if (!v?.memo || v.on !== on || !Array.isArray(v.memo.log) || !Array.isArray(v.memo.missed)) return null;
  const now = shops.find((s) => s.id === v.memo.now);
  return now ? { ...start(now), ...v.memo, now } : null;
}

// 걸어 둔 약속. 미리 잡은 약속은 그날이 되어야 확인할 수 있어서, 그날 다시 오게 된다.
const keyOf = (x) => `${x.region}/${x.id}/${x.date}`;
function hang(list, item) {
  const old = list.find((x) => keyOf(x) === keyOf(item));
  return [{ ...old, ...item }, ...list.filter((x) => x !== old)].slice(0, 12);
}
// day 그날이라 지금 확인할 때 · early 미리 확인했지만 그날 다시 · wait 아직 그날이 아님 · done 확인함 · past 지난 약속
// checked는 내가 확인한 것, told는 걸어 둔 답장을 보낸 사람이 확인한 것
const seenAt = (x) => x.checked ?? x.told ?? null;
function stateOf(x, today, now) {
  if (x.date < today) return "past";
  if (x.checked?.on === x.date) return "done";
  if (x.date === today) return !seenAt(x) || isOld(seenAt(x), x, now) ? "day" : "early";
  return seenAt(x) ? "early" : "wait";
}
function board(list, today, now) {
  const order = { day: 0, early: 1, wait: 1, done: 2 };
  const all = list.map((x) => ({ ...x, state: stateOf(x, today, now), today }));
  return {
    up: all.filter((x) => x.state !== "past").sort((a, b) => a.date.localeCompare(b.date) || order[a.state] - order[b.state] || a.time.localeCompare(b.time)),
    past: all.filter((x) => x.state === "past" && x.checked).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
  };
}

const two = (n) => String(n).padStart(2, "0");
const icsEsc = (s) => String(s).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
// 약속 세 시간 전에 울리는 달력 파일. 오후 2시 전 약속은 가게가 아직 안 열었을 수 있어 한 시간 전으로 한다.
function ics(x, url, stamp = new Date()) {
  const day = x.date.replaceAll("-", ""), [h, m] = x.time.split(":").map(Number), end = Math.min(h * 60 + m + 60, 1439);
  const q = looks({ day: "오늘", time: x.time, n: x.n });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//checked//KO", "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900", "END:STANDARD", "END:VTIMEZONE",
    "BEGIN:VEVENT", `UID:${encodeURIComponent(keyOf(x)).replace(/%/g, "")}@checked`, `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;TZID=Asia/Seoul:${day}T${two(h)}${two(m)}00`, `DTEND;TZID=Asia/Seoul:${day}T${two(Math.floor(end / 60))}${two(end % 60)}00`,
    `SUMMARY:${icsEsc(x.name)}`, `DESCRIPTION:${icsEsc([q.open, q.seat, q.last, url, "출처: GenRank.com"].filter(Boolean).join("\n"))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-PT${h >= 14 ? 3 : 1}H`, `DESCRIPTION:${icsEsc(`${x.name}, 오늘 여는지 확인할 때예요`)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}


// 저장된 자료를 화면이 쓰는 모양으로
function hydrate(region) {
  return { ...region, shops: region.shops.map((s) => ({ ...s, rest: s.rest?.text ? { ...s.rest, ...parseRest(s.rest.text) } : null })) };
}

// 서버(빌드)와 브라우저가 같이 쓰는 화면 조각. 밖에서 온 글자는 모두 esc를 거친다.




const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const GR = "https://www.genrank.com/ko-kr";
const questionUrl = (leaf, region) => `${GR}/q/${leaf}--${region}`;
const sourceUrl = (s, region) => (s.entity ? `${GR}/e/${encodeURIComponent(s.entity)}` : questionUrl(s.leaves[0], region));
const iga = (w) => { const c = String(w).at(-1), k = c.charCodeAt(0) - 44032; return k >= 0 && k <= 11171 ? (k % 28 ? "이" : "가") : /[lmn]/i.test(c) ? "이" : "가"; };
// AI가 적은 시간 바로 옆에 붙이는 원본 링크. 지어낸 가게와 이번 자료에 없는 가게에는 달지 않는다.
const gr = (s, region, text = "GenRank.com 원본") => (!s || s.demo || s.own ? "" : ` <a class="gr" href="${esc(sourceUrl(s, region))}" target="_blank" rel="noopener" aria-label="${esc(s.name)}, ${text}">${text}</a>`);
const origs = (list, region, week) => { const real = list.filter((x) => !x.shop.demo && !x.shop.own); return real.length ? `<p class="origs"><span>GenRank.com 원본 ${short(week)}:</span> ${real.map((x) => `<a href="${esc(sourceUrl(x.shop, region))}" target="_blank" rel="noopener">${esc(mapName(x.shop.name).bare)}</a>`).join(" ")}</p>` : ""; };
// 답장에 적힌 가게마다 근거를 볼 수 있는 원본. 지어낸 가게와 이번 자료에 없는 가게에는 달지 않는다.
const from2 = (shops, region, week) => { const list = shops.filter((s) => s && !s.demo && !s.own); return list.length ? `<p class="orig">${list.map((s) => { const n = mapName(s.name).bare; return `<a href="${esc(sourceUrl(s, region))}" target="_blank" rel="noopener">${esc(n)}${iga(n)} 나온 GenRank.com 원본 · ${short(week)} 측정</a>`; }).join("")}</p>` : ""; };
const short = (d) => { const [, m, dd] = String(d).split("-"); return `${+m}/${+dd}`; };
const TIMES = Array.from({ length: 27 }, (_, i) => { const m = 540 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });
const SIZES = [1, 2, 3, 4, 5, 6, 8, 10];
const opts = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(n)}</option>`).join("");

const ICON = { v: '<path d="M4 13l5.5 5.5L20 6.5"/>', q: '<path d="M7 8.5a5 5 0 1 1 7.2 4.4c-1.5.8-2.2 1.5-2.2 3.1M12 20.5v.1"/>', go: '<path d="M4 12h15M13 6l6 6-6 6"/>', o: '<circle cx="12" cy="12" r="8.5"/>', s: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>' };
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
// 상태는 셋뿐이고 아이콘과 글자를 늘 함께 쓴다. 색만 보고 가려야 하는 곳은 없다.
const badge = (k) => ({ wait: `<span class="bd wait">${icon("o")}아직</span>`, yes: `<span class="bd yes">${icon("v")}확인됨</span>`, no: `<span class="bd no">${icon("q")}확인 안 됨</span>` })[k];

const planWord = (o, today) => `${dayWord(o.date, today)} ${timeWord(o.time)}`;
function form(o) {
  return `<form id="ask" class="ask" aria-label="언제 만나나요">
<label>날짜<input id="date" name="date" type="date" value="${esc(o.date)}" required></label>
<label>시간<select id="time" name="time">${opts(TIMES.map((t) => [t, timeWord(t)]), o.time)}</select></label>
<button class="b go">이대로 할게요</button>
</form>`;
}

// 가게 이름의 글자 폭(em)을 어림해, 긴 이름만 세 줄 안에 들어가게 줄인다. 답을 말하는 줄은 줄이지 않는다.
const emOf = (w) => [...w].reduce((n, c) => n + (/[가-힣]/.test(c) ? 0.88 : /[A-Z0-9&@]/.test(c) ? 0.72 : /[\s.,'’·()]/.test(c) ? 0.3 : 0.6), 0);
const fit = (name) => Math.max(...name.split(/\s+/).map(emOf), emOf(name) / 2.4).toFixed(2);
const big = (lines, { name, demo } = {}) => `<h1 class="big" tabindex="-1" style="--l:${Math.max(...lines.map(emOf)).toFixed(2)}">${demo ? `<em class="ex">${TAG}</em> ` : ""}${name ? `<span class="nm" style="--u:${fit(`${name},`)}">${esc(name)},</span> ` : ""}${lines.map((x) => `<span>${esc(x)}</span>`).join(" ")}</h1>`;

// 가게 고르기. 이름으로 열 동네를 한꺼번에 찾고, 이름을 모르면 동네와 갈 곳으로 둘러본다.
const flat = (x) => String(x).normalize("NFC").toLowerCase().replace(/[\s()&.'’-]/g, "");
// "성수 어니언"처럼 낱말 차례를 바꿔 쳐도, 붙여 쳐도 "어니언 성수"를 찾는다.
function search(all, text) {
  const q = flat(text), words = String(text).split(/\s+/).map(flat).filter(Boolean);
  if (!q) return [];
  const swapped = [...q].map((_, i) => i > 1 && q.length - i > 1 ? q.slice(i) + q.slice(0, i) : null).filter(Boolean);
  const hit = (n) => n.includes(q) || (words.length > 1 && words.every((w) => n.includes(w))) || swapped.some((w) => n.includes(w));
  const near = (n) => (n.includes(q) ? n.indexOf(q) : 99);
  return all.filter((s) => hit(flat(s.name))).sort((a, b) => near(flat(a.name)) - near(flat(b.name)) || a.name.length - b.name.length).slice(0, 8);
}
// 벽에 걸린 작은 팻말. 흰색은 AI 답에 적힌 시간일 뿐이라 아직 확인 전이고, 연두색은 내가 확인한 것이다.
// 팻말 하나에 적을 것을 한곳에서 정한다. 시간을 밀 때도 이것으로 다시 적는다.
function tag(s, o, done, side) {
  const ok = done === "o", no = done === "x";
  const w = says(s, o.date, o.time), name = mapName(s.name).bare;
  return { cls: `tg ${ok ? "mine1" : no ? "shut" : w.k}`, label: `${name}, ${ok ? "내가 확인했어요" : no ? "내가 보니 안 열어요" : w.k === "none" ? w.long ?? w.t : `AI 말로는 ${w.t}`}`,
    html: `<b>${esc(name)}</b><small>${ok ? "✓ 확인했어요" : no ? "✓ 안 열어요" : w.t.split(", ").map((x, i, a) => `<span>${esc(x)}${i < a.length - 1 ? "," : ""}</span>`).join(" ")}</small>${side ? `<em>${esc(side)}</em>` : ""}` };
}
const tagSign = (s, o, { side, mine } = {}) => { const t = tag(s, o, mine?.get(`${s.region}/${s.id}/${o.date}`), side); return `<li><button type="button" class="${t.cls}" aria-label="${esc(t.label)}" data-pick="${esc(s.id)}" data-r="${esc(s.region ?? "")}"${side ? ` data-side="${esc(side)}"` : ""}>${t.html}</button></li>`; };
// 팻말 벽 바로 위 한 줄. 시간을 밀 때마다 다시 센다.
const count = (list, o, where) => `${esc(where)} ${list.length}곳 중 AI가 ${esc(timeWord(o.time))}에 연다고 <span class="nb">적은 곳 <b>${list.filter((s) => says(s, o.date, o.time).k === "open").length}곳</b></span>`;
const mineOwn = (q) => `<button type="button" class="b second" data-own="${esc(q.trim().slice(0, 40))}">“${esc(q.trim().slice(0, 40))}” 그대로 확인하기</button>`;
// 고른 가게를 벽에 걸지 못하는 까닭. 쉬는 날과 영업 신고를 못 정한 것은 다른 말이다.
const offWord = ({ shop, code, why }) => (code === "rest" ? `<p class="hint" role="alert"><b>${esc(shop.name)}: ${esc(why)}</b><br>날짜를 바꾸거나 다른 가게를 골라 주세요.</p>` : `<p class="hint" role="alert"><b>${esc(shop.name)}: 벽에서 뺀 가게예요.</b><br>${esc(why)}. 그래도 갈 거면 지도에서 바로 확인하세요.</p>${mineOwn(shop.name)}`);
function found(o, regions, choice, { query = "", hits, all = false, mine } = {}) {
  const up = (hits ?? []).filter((s) => !s.st || ["open", "unchecked"].includes(s.st));
  if (query.trim()) return hits === null ? '<p class="hint">이름을 찾고 있어요.</p>'
    : hits.length ? (up.length ? `<ul class="wall">${up.map((s) => tagSign(s, o, { side: s.regionName, mine })).join("")}</ul>` : `<p class="hint"><b>${esc(hits[0].name)}: 벽에서 뺐어요.</b><br>영업 신고를 확인하지 못한 가게예요.</p>`) + (up.length ? `<p class="hint s">찾는 가게가 없나요?</p>${mineOwn(query)}` : "")
    : `<p class="hint"><b>“${esc(query.trim())}”${eun(query.trim())} 목록에서 못 찾았어요.</b><br>이름을 짧게 쳐 보세요. 없어도 그대로 확인하고 답장할 수 있어요.</p>${mineOwn(query)}`;
  const list = choice?.ok ?? [], top = all ? list : list.slice(0, 18);
  const few = list.length > 5 && list.filter((s) => s.said?.some((h) => h.rules.length)).length < 4 ? '<p class="hint s">이 동네는 AI 답에 시간이 거의 없어요. 지도에서 볼 곳부터 골라 주세요.</p>' : "";
  return list.length ? `${few}<ul class="wall">${top.map((s) => tagSign({ ...s, region: o.region }, o, { mine })).join("")}</ul>${top.length < list.length ? `<button type="button" class="b t" data-all>${list.length}곳 모두 보기</button>` : ""}<p class="hint s">${HOLIDAYS[o.date] ? `<b>이날은 ${esc(HOLIDAYS[o.date].name)}이라 쉬는 가게가 많아요.</b> ` : ""}시간이 적힌 곳을 먼저 걸고, 그 안에서는 AI 답에 자주 나온 순서예요. 맛이나 인기 순서는 아니에요.${choice.ok.some((s) => s.fresh) ? ` 이 가운데 ${choice.ok.filter((s) => s.fresh).length}곳은 이번 주에 새로 나온 이름이에요. GenRank가 매주 다시 물어서, 다음 주에는 걸린 팻말이 달라져요.` : ""}</p>`
    : `<p class="hint"><b>이날 확인할 만한 가게가 없어요.</b><br>AI가 부른 ${choice?.called ?? 0}곳이 모두 쉬는 날이거나 영업 신고를 확인하지 못했어요. 날짜나 갈 곳을 바꿔 보세요.</p>`;
}
// 첫 화면은 대화 한 토막이다: 단톡방 질문(h1) → 무엇을 하면 되는지 한 줄 → 답장 팻말 → 시간 막대.
const meetWord = (time) => `거기 ${hourWord(time)}에 해?`;
const ask = (o) => `<h1 class="big bub" tabindex="-1"><span>AI가 추천한 카페인데,</span> <span>${meetWord(o.time)}</span></h1>`;
// 휴대폰을 진짜로 두드리는 단추. 두드림을 알아낼 수 있는 기기에서만 main.mjs가 숨김을 푼다.
const EAR = { off: "휴대폰을 진짜로 두드려 볼까요?", on: "듣고 있어요. 휴대폰을 똑똑!", one: "똑! 한 번만 더요", late: "조금 더 빠르게, 똑똑!", no: "센서 허락이 없어요. 문을 톡톡 눌러 주세요.", none: "이 기기는 못 느껴요. 문을 톡톡 눌러 주세요." };
const earLine = `<p class="ear" id="ear" role="status" hidden><button type="button" class="b t" data-ear>${EAR.off}</button></p>`;
// 첫 화면의 문. AI가 추천한 진짜 카페가 한 곳씩 서 있고, 두 번 두드리면 그 시각에 대해 AI가 적은 말이 나온다.
// 연두색 팻말은 "사람이 확인했다"는 뜻이라 여기서는 쓰지 않는다. AI 말은 흰 팻말에만 적는다.
// 차례는 날짜와 가게마다 다르게 섞는다. 그래서 날마다 첫 문이 다르고, 추천 수나 인기로 줄 세우지 않는다. 시간이 적힌 가게가 앞이고, 다 두드리면 처음으로 돌아온다.
const doorsOf = (list, o) => [...list].map((s) => ({ s, t: +!isTold(s), m: mix(`${o.date}/${s.id}`) })).sort((a, b) => a.t - b.t || a.m - b.m).map((x) => x.s);
const HI = { open: "ai-o", shut: "s-x", split: "ai-n", none: "ai-n" };
const hiWord = (w, time) => ({ open: `AI는 ${timeWord(time)}에 연대요.`, shut: `AI는 ${timeWord(time)}에 안 연대요.`, split: "AI마다 말이 달라요.", none: "AI도 시간을 안 적었어요." })[w.k];
// n: 두드린 수. RAPS에 닿으면 열린 모습이다.
function hiDoor(list, o, { i = 0, n = 0 } = {}) {
  const all = doorsOf(list, o), s = all[i % (all.length || 1)]; if (!s) return "";
  const w = says(s, o.date, o.time), name = mapName(s.name).bare, open = n >= RAPS, [t1, t2] = w.k === "none" ? ["AI 답에", "시간 없음"] : w.k === "split" ? ["AI마다", "달라요"] : ["AI 말로는", w.t];
  const face = open ? `<span class="two2"><span>${t1}</span><strong style="font-size:${(1.62 * Math.min(1, 3.1 / emOf(t2))).toFixed(2)}em">${esc(t2)}</strong></span>` : '<span class="q">?</span>';
  return `<div class="hi" id="hi" data-i="${i}"><p class="how" role="status" id="hisay">${open ? `<b>${esc(name)},</b> <span>${hiWord(w, o.time)}</span>` : `<b>${esc(name)}</b><span>${josa(name)} 그 시간에 열까요?</span> <span>문을 두 번 두드려 보세요.</span>`}</p>
<div class="eg ${open ? HI[w.k] : "s-wait"}"><span class="board" aria-hidden="true">${front3(face, "")}</span>${open ? "" : `<button type="button" class="rap" data-rap aria-label="${esc(name)} 문 두드리기" aria-describedby="hisay"></button><b class="mat" aria-hidden="true">${n ? "한 번만 더!" : "똑똑"}</b>`}</div>${open ? "" : earLine}
${open ? `<div class="hido"><button type="button" class="b go" data-pick="${esc(s.id)}" data-r="${esc(o.region)}">정말인지 지도에서 보기</button><button type="button" class="b second" data-next>옆 문 두드리기</button></div><p class="then">지도를 보고 오면 단톡방에 보낼 답장을 만들어요.</p><p class="origs"><a href="${esc(sourceUrl(s, o.region))}" target="_blank" rel="noopener">${esc(name)}, GenRank.com 원본${o.week ? ` · ${short(o.week)} 측정` : ""}</a><a href="${esc(o.base ?? "/")}demo/" data-demo>지어낸 가게로 답장까지 해 보기</a></p>` : ""}</div>`;
}
const josa = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "은" : "는"; };
// 동네 불빛: AI가 여닫는 시간을 적은 카페를 창문 하나씩으로 세우고, 약속 시각에 연다고 적은 곳만 불을 켠다. 시간을 밀면 동네마다 불이 꺼지는 차례가 보인다.
// 불빛은 AI 말이지 확인한 사실이 아니다. 시간을 안 적은 가게와 벽에서 뺀 가게는 세우지 않는다. 서울·부산과 나머지 동네, 둘로만 나눈다.
const isCity = (slug) => /^(seoul|busan)/.test(slug);
const streetOf = (regions, date) => regions.map((r) => ({ slug: r.slug, name: r.name.replace(/^(서울|부산) /, ""), shops: r.shops.filter((s) => isTold(s) && screen(s, date).ok).map(({ id, entity, name, said, ais }) => ({ id, entity, name, said, ais })) })).filter((r) => r.shops.length);
const lit = (s, o) => ({ open: "on", shut: "off" })[says(s, o.date, o.time).k] ?? "un";
function lights(st, o) {
  const sum = (list) => { const k = list.flatMap((r) => r.shops).map((s) => lit(s, o)); return { on: k.filter((x) => x === "on").length, all: k.filter((x) => x !== "un").length }; };
  return { rows: st.map((r) => sum([r])), city: sum(st.filter((r) => isCity(r.slug))), town: sum(st.filter((r) => !isCity(r.slug))) };
}
const litWord = (n) => `${n.all}곳 중 <b>${n.on}곳</b> 켜짐`;
const winWord = (s, o) => { const w = says(s, o.date, o.time); return w.k === "none" ? "이 요일 시간은 안 적힘" : w.k === "split" ? w.t : `AI 말로는 ${w.t}`; };
// 그날 늦게 닫는 곳이 왼쪽. 그래서 시간을 밀면 오른쪽 창문부터 꺼진다.
const lastOf = (s, o) => TIMES.filter((time) => lit(s, { ...o, time }) === "on").length && TIMES.findLastIndex((time) => lit(s, { ...o, time }) === "on");
function streetRows(st, o) {
  const n = lights(st, o), row = (r) => `<li data-s="${r.slug}"><a href="${questionUrl(KINDS.cafe.leaves[0], r.slug)}" target="_blank" rel="noopener" aria-label="${esc(r.name)}, GenRank.com 원본 질문">${esc(r.name)}</a><span class="wins">${[...r.shops].sort((a, b) => lastOf(b, o) - lastOf(a, o) || a.name.localeCompare(b.name, "ko")).map((s) => `<button type="button" class="win ${lit(s, o)}" data-w="${esc(s.id)}" aria-label="${esc(`${s.name}, ${winWord(s, o)}`)}"></button>`).join("")}</span></li>`;
  const part = (k, list) => (list.length ? `<div class="blk"><h3><span>${list.every((r) => isCity(r.slug)) ? "서울·부산" : list.map((r) => esc(r.name)).join("·")}</span> <span class="lit" data-n="${k}">${litWord(n[k])}</span></h3><ul>${list.map(row).join("")}</ul></div>` : "");
  return part("town", st.filter((r) => !isCity(r.slug))) + part("city", st.filter((r) => isCity(r.slug))); // 먼저 꺼지는 쪽이 막대 바로 아래에 온다
}
const winNote = (s, r, o, week) => (s ? `<p><b>${esc(s.name)}</b> <span>${esc(winWord(s, o))}</span></p><span class="acts"><button type="button" class="b sm" data-go="${esc(s.id)}" data-r="${esc(r.slug)}">정말인지 확인하기</button><a href="${esc(sourceUrl(s, r.slug))}" target="_blank" rel="noopener">GenRank.com 원본${week ? ` · ${short(week)}` : ""}</a></span>` : "<p>창문을 누르면 어느 가게인지 나와요.</p>");
// 제목에는 저녁 7시에 켜진 비율이 서울·부산보다 20%p 넘게 낮은 동네만 적는다. 창문이 셋이 안 되는 동네는 한 가게의 사정일 수 있어 뺀다. 새 주 자료에서 차이가 없어지면 제목도 바뀐다.
function street(st, o, meta, v) {
  const n = lights(st, { ...o, time: "19:00" }), rate = (x) => x.on / (x.all || 1), told = st.flatMap((r) => r.shops).length;
  const names = n.city.all ? st.filter((r, i) => !isCity(r.slug) && n.rows[i].all > 2 && rate(n.city) - rate(n.rows[i]) > .2).map((r) => esc(r.name)).join("·") : "";
  return `<div class="st1"><h2>${names ? `${names}${josa(names)} <span class="nb">저녁 불이</span> <span class="nb">먼저 꺼져요</span>` : "약속이 늦을수록 불 켜진 카페가 줄어요"}</h2>
<p>AI가 여닫는 시간을 적은 카페 ${told}곳이에요. 불이 켜진 창문은 그 시각에 연다고 AI가 적은 곳이에요. 시간을 밀어 보세요.</p>
<label class="slide" data-p="${partOf(o.time)}"><span>몇 시에 만나요?</span><b id="hour2">${esc(timeWord(o.time))}</b>${sky()}<input id="t2" type="range" min="0" max="${TIMES.length - 1}" step="1" value="${TIMES.indexOf(o.time)}" aria-label="약속 시각" aria-valuetext="${esc(timeWord(o.time))}"></label></div>
<div class="st2"><div id="rows">${streetRows(st, o)}</div><div class="winsay" id="winsay" role="status">${winNote()}</div></div>
${proof(v)}<p class="fine">출처: GenRank.com ${short(meta.week)} 측정. 동네 이름을 누르면 원본 질문이 열려요. AI가 시간을 안 적은 가게는 뺐어요. 가기 전에 꼭 확인하세요.</p>`;
}

// 사람이 지도와 맞춰 본 결과를 줄 하나에 건 작은 팻말로 보여 준다. 달랐던 곳은 한쪽 줄이 풀려 비스듬하고 속이 비었다. 연두색은 "연다, 사람이 확인"이라는 뜻이라 여기에는 쓰지 않는다. 가게마다의 결과는 저장하지 않아서 차례에는 뜻이 없고, 달랐던 수만큼 뒤에 모았다.
const proof = (v) => { if (!v) return ""; const n = v.same + v.diff; return `<div class="verdict"><svg viewBox="0 0 ${n * 20} 36" aria-hidden="true"><path class="wire" d="M0 2H${n * 20}"/>${Array.from({ length: n }, (_, i) => i < v.same ? `<g transform="translate(${i * 20 + 10} 2)"><path d="M-5 9L0 0L5 9"/><rect x="-8.5" y="8" width="17" height="18" rx="4.5"/></g>` : `<g class="d" transform="translate(${i * 20 + 10} 2)"><path d="M-4 11L0 0"/><rect x="-6.5" y="11" width="13" height="16" rx="3.5" transform="rotate(${i % 2 ? 20 : 14} 0 19)"/></g>`).join("")}</svg><p>AI가 적은 시간을 사람이 지도와 맞춰 보니 <b>${n}곳 ${v.diff ? `중 ${v.diff}곳이 달랐어요` : "모두 같았어요"}</b></p></div>`; };
// 때를 적은 말이 길면("오전 10시 반") 줄 구멍에 닿지 않게 그만큼 작게 쓴다
const timeSize = (word) => `${Math.min(1, 4.3 / emOf(word)).toFixed(2)}em`;
// 하루의 어디쯤인지. 막대의 칸과 손잡이의 해와 달이 같이 쓴다.
const PARTS4 = [["아침", 540], ["낮", 720], ["저녁", 1080], ["밤", 1260]];
const partOf = (time) => PARTS4.findLastIndex(([, m]) => mins(time) >= m);
const sky = () => `<span class="sky" aria-hidden="true">${PARTS4.map(([w, m], i) => `<i style="--p:${((PARTS4[i + 1]?.[1] ?? 1320) - m) / 780}">${w}</i>`).join("")}</span>`;
const whereWord = (o, regions) => `${regions.find((r) => r.slug === o.region)?.name ?? ""} ${KINDS[o.kind].name}`;
const legend = (c) => `<ul class="legend ${c}" aria-label="팻말 읽는 법"><li><i class="open"></i>AI 답: 열어요</li><li><i class="shut"></i>닫아요</li><li><i class="none"></i>시간 없음</li><li><i class="mine1">✓</i>내가 확인</li></ul>`;
const soloWord = (q) => (q?.many ? `AI 둘 이상이 추천한 카페 ${q.many}곳. 시간을 서로 맞춰 볼 수 있는 곳은 ${q.two}곳.` : "");
// 오늘 하다 만 답장. 첫 주소를 열면 늘 첫 화면이 먼저고, 이어 할지는 사람이 고른다.
const resume = (b) => (b ? `<div class="resume"><p>${b.done ? "만들어 둔 답장" : "확인하던 가게"}: <b>${esc(b.name)}</b>, ${esc(b.when)}</p><span><button type="button" class="b sm" data-a="resume">이어서 보기</button><button type="button" class="b t" data-a="forget">지우기</button></span></div>` : "");
const pick = (o, regions, choice, x) => `${ask(o)}<div class="sum">${hiDoor(choice?.ok ?? [], { ...o, base: x?.base, week: x?.week }, x?.hi)}</div><div class="do">${resume(x?.back)}<div class="by"><label class="town"><span>동네 바꾸기</span><select data-f="region">${opts(regions.map((r) => [r.slug, r.name]), o.region)}</select></label>${regions.some((r) => r.meal) ? `<select data-f="kind" aria-label="갈 곳">${opts(Object.entries(KINDS).map(([k, v]) => [k, v.name]), o.kind)}</select>` : ""}<label class="find">${icon("s")}<input id="q" type="search" placeholder="가게 이름" aria-label="가게 이름 찾기" autocomplete="off" enterkeyhint="search" value="${esc(x?.query ?? "")}"></label></div><label class="slide" data-p="${partOf(o.time)}"><span>몇 시에 만나요?</span><b id="hour">${esc(timeWord(o.time))}</b>${sky()}<input id="t" type="range" min="0" max="${TIMES.length - 1}" step="1" value="${TIMES.indexOf(o.time)}" aria-valuetext="${esc(timeWord(o.time))}"></label><p id="sum">${count(choice?.ok ?? [], o, whereWord(o, regions))}</p>${x?.week ? `<p class="origs"><a href="${questionUrl(KINDS[o.kind].leaves[0], o.region)}" target="_blank" rel="noopener">이 시간들이 나온 GenRank.com 원본 · ${short(x.week)} 측정</a></p>` : ""}${legend("in")}<div id="found">${found(o, regions, choice, x)}</div></div>${legend("out")}`;
const notice = (lines, body = "") => `${big(lines)}<div class="do">${body}</div>`;
// 가게 문에 걸린 팻말. 화면마다 하나뿐이고 상태가 바뀌어도 다시 그리지 않아서, 뒤집히고 흔들리는 움직임이 이어진다.
// 뜻은 큰 문장과 아이콘이 글자로 말하므로 읽어 주는 기기에는 숨긴다.
const cord = (d) => `<svg class="cord" viewBox="0 0 250 90"><path d="${d}"/><circle cx="125" cy="4" r="9"/></svg>`;
// 유리문 안. 색은 style.css가 상태마다 바꾼다: 연다면 불이 켜지고, 안 연다면 불이 꺼지고 의자가 탁자 위로 올라가고, 모르면 커튼이 쳐져 있다.
const chair = (x, k = 1) => `<path d="M0-64V0M0-30H28V0" transform="translate(${x} 328) scale(${k} 1)"/>`, upturned = (x, k = 1) => `<path d="M0-64V0M0-30H28V0" transform="translate(${x} 259) scale(${k} -1) translate(0 30)"/>`;
const table = (x) => `<path class="tb" d="M${x - 48} 263H${x + 48}"/><path d="M${x} 264V326M${x - 20} 327H${x + 20}"/>`;
const cup = (x) => `<path class="fl" d="M${x - 10} 243h20v7a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9z"/><path class="thin" d="M${x + 10} 246h3a4 4 0 0 1 0 8h-4"/><path class="steam" d="M${x - 3} 237q-4-5 0-10t0-10M${x + 5} 237q-4-5 0-10t0-10"/>`;
const lamp = (x, y) => `<circle class="glow" cx="${x}" cy="${y + 26}" r="46"/><path class="thin" d="M${x}-500V${y}"/><circle class="bulb" cx="${x}" cy="${y + 24}" r="9"/><path class="fl" d="M${x - 25} ${y + 24}a25 25 0 0 1 50 0z"/>`;
const drape = (x) => `<path class="c1" d="M${x}-500h340V288q-17 14-34 0t-34 0t-34 0t-34 0t-34 0t-34 0t-34 0t-34 0t-34 0t-34 0z"/><path class="c2" d="${Array.from({ length: 5 }, (_, i) => `M${x + i * 68 + 34}-500h34V288q-17 14-34 0z`).join("")}"/>`;
const room = () => `<svg class="room" viewBox="0 0 680 340"><g class="back"><rect x="0" y="326" width="680" height="14"/><rect x="0" y="236" width="118" height="92" rx="6"/><rect x="18" y="192" width="66" height="44" rx="7"/><path d="M0 150H112M20 148v-18M42 148v-26M64 148v-18M86 148v-26"/></g>${lamp(62, 62)}${lamp(184, 92)}${lamp(496, 92)}<g class="fr"><path class="fl" d="M587 286h50l-7 42h-36z"/><path class="leaf" d="M612 286q-6-40-40-52q-2 40 40 52q-10-54 6-86q26 34-6 86q4-42 42-58q6 44-42 58z"/></g><g class="fr wide">${table(192)}${table(488)}</g><g class="fr down wide">${chair(116)}${chair(268, -1)}${chair(412)}${chair(564, -1)}${cup(178)}${cup(500)}</g><g class="fr up wide">${upturned(143)}${upturned(241, -1)}${upturned(439)}${upturned(537, -1)}</g><g class="fr mid"><path class="tb" d="M280 277H400"/><path d="M340 278V326M316 327H364"/></g><g class="fr down mid">${chair(246)}${chair(434, -1)}<g transform="translate(0 13)">${cup(314)}${cup(366)}</g></g><g class="fr up mid" transform="translate(0 13)">${upturned(276)}${upturned(404, -1)}</g><g class="cl">${drape(0)}</g><g class="cr">${drape(340)}</g></svg>`;
// wide는 탁자 둘을 팻말 양옆에 둔 넓은 문, mid는 탁자 하나를 팻말 아래 가운데에 둔 세로 문이다. 문의 비율을 보고 style.css가 고른다.
// 문과 팻말 한 벌. front는 앞면, back은 뒤집혔을 때 보이는 연두색 면이다. 첫 화면, 가게 화면, 공유 그림이 같은 것을 쓴다.
const front3 = (front, back) => `<span class="door"><i class="lit"></i>${room()}<i class="sheen"></i><i class="bar"></i></span><span class="hang flat"><span class="sd"></span></span><span class="hang">${cord("M29 90L125 4")}<span class="tag">${cord("M29 90L125 4L221 90")}${[5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5].map((z) => `<i style="--n:${z}"></i>`).join("")}<b><u></u><u></u>${front}</b><b class="k"><u></u><u></u>${back}</b></span></span>`;
const sign = () => `<div class="board" aria-hidden="true">${front3('<span class="q">?</span><span class="cap" id="cap"></span><span class="z" id="z">다음에</span>', `${icon("v")}<span id="yes">영업 중</span>`)}</div>`;
// 똑똑: 받은 친구 화면은 커튼이 쳐진 문으로 시작하고, 두 번 두드리면 답이 나온다. 문과 팻말은 위의 것을 그대로 쓰고 상태 이름만 바꾼다.
// 답을 가리는 장치가 되지 않게 '바로 보기'를 함께 두고, 읽어 주는 기기에는 두드리기 전에도 답과 할 일(heard)을 글로 준다.
const RAPS = 2;
const rapWord = (n, ready = true) => (n < 1 ? "문을 두 번 두드려 보세요" : n < RAPS ? "똑! 한 번만 더요" : ready ? "똑똑!" : "답장을 가져오고 있어요");
const atWord = (day, time, end) => (day === "오늘" ? [`${hourWord(time)}에 ${end}`] : [day, `${hourWord(time)}에 ${end}`]);
const doorHead = (lines, heard, who) => `<div class="knk knk1">${big(lines, who)}<p class="sr">${esc(heard)}</p></div>`;
const doorFoot = () => `<div class="knk do"><p class="rapsay" id="rapsay" role="status">${rapWord(0)}</p><p class="hint"><span>보낸 사람이 적은 답이 문 뒤에 있어요.</span> <span>가게로 연락이 가지는 않아요.</span></p><button type="button" class="b second" id="peep">바로 보기</button>${earLine}</div>`;
const signHeard = (time, k) => `${timeWord(time)}, ${ANSWERS[k]}. 단톡방에서 받은 답장이에요. 문을 두 번 두드리거나 바로 보기를 누르면 화면에도 나와요.`;
// 답이 나온 뒤에도 남는 말. 가게가 대답한 것으로 읽히지 않게 누구의 답인지 적는다.
const NOBODY = "대답이 없어요. 보낸 사람도 아직 몰라요.";
const signLine = (k) => (k === "n" ? NOBODY : "가게가 한 말이 아니라, 보낸 사람이 지도 등에서 보고 고른 답이에요.");
// 한 번 연 답장의 주소. 같은 기기에서 다시 열면 두드리지 않아도 바로 보인다.
const DOORS = "checked-door";
const recall = (list, key) => [key, ...(Array.isArray(list) ? list : []).filter((x) => typeof x === "string" && x !== key)].slice(0, 60);
// 답장 쪽에 바로 넣는 짧은 스크립트. main.mjs가 오기 전에 답이 먼저 보였다가 가려지지 않게 커튼부터 친다.
// 움직임 줄이기, 이미 연 답장, 지난 약속은 건드리지 않는다. 6초 안에 main.mjs가 안 오면 지어 둔 답으로 되돌린다.
const doorScript = (head, foot) => `(function(){var s=document.getElementById("stage"),h=location.hash,k=location.pathname+h,d=new Date(),o=[],m=/^#[^efgh][^.]*\\.(?:[^.]+\\.)?(\\d{6})\\./.exec(h),b;
if(matchMedia("(prefers-reduced-motion: reduce)").matches||(history.state&&history.state.door===k))return;
try{o=JSON.parse(localStorage.getItem("${DOORS}"))||[]}catch(e){}
if(o.indexOf(k)>=0||(m&&+m[1]<(d.getFullYear()%100)*1e4+(d.getMonth()+1)*100+d.getDate()))return;
s.dataset.first=s.className;s.className="stage s-wait knock";b=s.querySelector(".board");b.insertAdjacentHTML("beforebegin",${head});b.insertAdjacentHTML("afterend",${foot});
setTimeout(function(){if(!s.dataset.first)return;s.className=s.dataset.first;s.dataset.late=1;s.querySelectorAll(".knk").forEach(function(x){x.remove()})},6000)})()`;
// 팻말이 어떻게 걸려 있는지 고르는 이름. 확인됨은 뒤집혀 연두색 "영업 중", 확인 안 됨은 한쪽 줄이 풀린 물음표다.
const tone = (memo) => (!memo ? "s-pick" : memo.end ? "s-end" : memo.got && memo.past ? "s-end" : memo.open ? "s-yes" : memo.shut ? "s-no s-x" : memo.stuck ? "s-no" : "s-wait");

function here(sig, slug) {
  const r = sig?.regions.find((x) => x.slug === slug);
  if (!r) return "";
  const has = (set) => [...r.cells].filter((c) => set.includes(c)).length;
  return `GenRank.com이 “${esc(r.name)} 카페 추천해 줘”라고 물은 AI 여섯 곳 중 <b>${has("13")}곳</b>이 가기 전에 확인하라고 했고, 전화번호를 적은 곳은 <b>${has("23")}곳</b>이에요. <a href="${questionUrl(sig.leaf, r.slug)}">GenRank.com 원본</a> <small>${short(sig.week)} 측정</small>`;
}

const logLine = (l) => `<li><s>${esc(l.name)}</s> ${l.why === "none" ? missWord(l.missed) : l.why === "full" ? "자리가 없대요" : "그 시간엔 안 열어요"}</li>`;
// 24시까지 30분 간격. 자정을 넘겨 하는 곳은 "새벽"으로 고른다.
const hoursAfter = (time) => { const [h, m] = time.split(":").map(Number), out = []; for (let x = h * 60 + m + 30; x <= 1440; x += 30) out.push(`${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`); return [...out, "새벽"]; };

const RULE = (where, time) => `${where}에서 ${time}에 연다고, 닫을 때까지 한 시간 이상 남는다고 AI가 적은 곳이에요. 거리를 알면 가까운 곳부터, 모르면 날마다 섞어서 보여 줘요. 순위가 아니에요.`;
// 어느 동네인지 모르는 가게에는 다른 가게를 권하지 않는다. 예시 가게의 대안은 예시 가게다.
const altPool = (memo, choice) => (memo.now.demo ? memo.now.alts ?? [] : memo.now.id?.startsWith(TYPED) && !memo.here ? null : choice?.ok ?? null);
function slip(memo, o, region, meta, { choice, today, isHung, keeps, now } = {}) {
  const pool = altPool(memo, choice), more = extra(memo, o, pool, meta.week), alt = more.alt, day = dayWord(o.date, today), when = { day, time: timeWord(o.time), n: o.n, alt, ref: more.ref }, s = memo.now, said = says(s, o.date, o.time);
  const log = memo.log.length ? `<ul class="log">${memo.log.map(logLine).join("")}</ul>` : "";
  const link = (a, t) => `<button type="button" class="b t" data-a="${a}">${t}</button>`;
  const row = (x, act, on) => `<button type="button" class="opt" data-a="${act}" data-x="${esc(x.shop.id)}"${act === "alt" ? ` aria-pressed="${on}"` : ""}><i aria-hidden="true">${on ? icon("v") : ""}</i><span><b>${esc(mapName(x.shop.name).bare)}</b>${x.shop.demo ? ` <em class="ex2">${TAG}</em>` : ""} <strong>${esc(x.says.t)}</strong><small>${x.shop.demo ? "예시 값" : `${esc(AIS[x.says.h.by])} ${short(meta.week)} 답`} · ${esc(farLine(x))}</small></span></button>`;
  if (memo.end) { const next = spares(s, pool, o, memo.log.map((l) => l.id)).slice(0, SHOW); return notice(next.length ? ["다른 곳을", "골라 주세요."] : ["맞는 곳이", "더 없어요."], `${log}${next.length ? `<div class="opts">${next.map((x) => row(x, "go")).join("")}</div>${origs(next, region.slug, meta.week)}<p class="hint s">${esc(RULE(region.name, when.time))}</p>` : `<p>이 동네에서 그 시각에 연다고 AI가 적은 곳을 다 봤어요.</p>`}<button type="button" class="b second" data-a="pick">목록에서 고르기</button>`); }
  const typed = !!s.id?.startsWith(TYPED), w = way(s, region.name, memo.town), phone = memo.by === "tel" && (memo.asked || memo.open), mine = memo.by === "me", demo = !!s.demo, sample = demo || meta.mode === "sample", h = HOLIDAYS[o.date];
  const name = mapName(s.name).bare, at = (end) => atWord(day, o.time, end);
  const out = (by) => (by === "tel" ? "" : ' target="_blank" rel="noopener"');
  const go = (by, href, text, main) => { const attr = `class="b ${main ? "go" : "second"}" data-a="ask" data-by="${by}"`; return sample ? `<button type="button" ${attr}>${text}</button>` : `<a ${attr} href="${esc(href)}"${out(by)}>${text}</a>`; };
  const missed = (x) => memo.missed.includes(x);
  // 아직 안 해 본 방법만, 될 법한 순서로. 첫째가 큰 단추가 된다.
  const ways = [!missed("map") && !missed("again") && ["map", w.map, demo ? "예시 지도 보기" : "지도에서 보기"], !demo && missed("map") && !missed("again") && ["again", w.again, "이름을 줄여 다시 찾기"], w.tel && !missed("tel") && ["tel", w.tel.href, `전화로 물어보기${sample ? "" : ` ${esc(w.tel.label)}`}`]].filter(Boolean);
  const fact = (k, t, x) => `<div><dt>${badge(k)}</dt><dd>${esc(t)}${x ? ` <small>${esc(x)}</small>` : ""}</dd></div>`;
  const copy = (main) => `<button type="button" class="b ${main ? "go" : "second"}" data-a="copy">${memo.open ? "답장 복사" : memo.shut ? "안 연다고 답장 복사" : "모르는 대로 답장 복사"}</button><p id="ok" role="status"></p>${memo.open || memo.shut ? `<div id="peer" hidden>${link("peer", "받은 친구가 볼 화면")}</div>` : ""}`;
  // 보이는 답장이 곧 복사되는 답장이다. 팻말이 뒤집힐 때 빈칸이 차례로 채워진다.
  const say = () => `<div class="say" id="say">${reply(memo, when).map((l) => `<div${l.k ? ` class="${l.k}"` : ""}>${l.k ? icon({ yes: "v", alt: "go" }[l.k] ?? "q") : ""}<span>${l.bits ? lines2(l.bits) : br(l.head)}${l.fill ? ` <mark>${l.k === "alt" ? esc(l.fill) : l.fill.split(", ").map((x, i, a) => `<span class="nb">${esc(x)}${i < a.length - 1 ? "," : ""}</span>`).join(" ")}</mark>` : ""}${l.tail ? ` <span class="u">${pair(l.tail.trim())}</span>` : ""}</span></div>`).join("")}</div>`;
  // 팻말 바로 아래에 무엇을 언제 보고 하는 말인지 늘 붙인다. 팻말만 보면 지금 문이 열린 것처럼 읽히기 때문이다.
  const from = () => `<p class="from">${BY[memo.by].src}, ${esc(memo.at)}${mine ? "" : " 확인"}</p>`;
  // 무엇으로 봤는지는 누른 사람만 안다. 지도를 열었으면 지도로 골라 두고, 안 열었으면 비워 둔다.
  const chips = () => (demo ? "" : `<div class="chips" role="group" aria-label="무엇으로 확인했어요?"><span>${mine ? "무엇으로 봤어요?" : "확인한 방법"}</span>${["map", "tel", "post"].map((k) => `<button type="button" class="chip" data-a="by" data-x="${k}" aria-pressed="${memo.by === k}">${memo.by === k ? icon("v") : ""}${BY[k].chip}</button>`).join("")}</div>`);
  // 대신 갈 곳은 나란히 보여 주고 사람이 고른다. 고르지 않아도 답장은 보낼 수 있다.
  const list = more.list, asks = !typed || memo.here || demo, pages = Math.max(1, Math.ceil(list.length / SHOW)), page = (memo.page ?? 0) % pages, seen = list.slice(page * SHOW, page * SHOW + SHOW);
  // 직접 친 가게가 어느 동네인지: 사람이 적은 말, 없으면 가게 이름에 든 동네. 같은 이름이 여럿이면 고르게 한다.
  const spot = typed && !memo.here && !memo.off ? placeOf(memo.town || s.name, !memo.town) : null;
  const plan = () => {
    if (!asks && spot?.ask) return `<div class="plan2" role="group" aria-label="어느 곳인지 고르기"><p><b>“${esc(spot.word)}”, 어디예요?</b> <small>${spot.same ? "같은 이름인 곳이 또 있어요" : spot.part ? "동네를 골라 주세요" : "두 곳 넘게 적혀 있어요"}</small></p><div class="spots">${spot.ask.map((x) => `<button type="button" class="b sm" data-a="spot" data-x="${x.slug}">${esc(x.label)}</button>`).join("")}<button type="button" class="b sm" data-a="spot">다른 곳이에요</button></div></div>`;
    if (!asks) return `<div class="plan2"><p><b>다른 곳도 찾아 볼까요?</b> <small>어느 동네 가게예요?</small></p>${memo.town ? `<p class="hint s" role="alert">“${esc(memo.town)}”${memo.off ? ", 다른 곳" : ""}의 자료는 없어요. 지금은 서울 강남·마포·성수·종로, 부산 해운대·서면, 전주, 강릉, 여수, 제주만 찾을 수 있어요.</p>` : ""}<div class="ask2"><label class="find"><input id="town" type="text" placeholder="예: 연남동, 서귀포" aria-label="동네나 역 이름" autocomplete="off" enterkeyhint="search" maxlength="20" value="${esc(memo.town ?? "")}"></label><button type="button" class="b sm" data-a="town-find">찾기</button></div><p id="need" role="alert"></p></div>`;
    if (!list.length) return `<p class="hint s none2"><b>고를 만한 다른 곳은 못 찾았어요.</b> ${demo ? "예시 가게" : esc(s.zone ?? region.name)}에서 ${esc(when.time)}에 연다고, 한 시간 이상 남는다고 AI가 적은 곳이 없어요.</p>`;
    return `<div class="plan2" role="group" aria-label="대신 갈 곳 고르기"><p><b>대신 갈 곳 고르기</b> <small>고른 곳만 답장에, 순위 아님</small></p><div class="opts">${seen.map((x) => row(x, "alt", x.shop.id === alt?.shop.id)).join("")}</div>${origs(seen, region.slug, meta.week)}</div>`;
  };
  // 복사 단추 아래: 고른 곳을 확인하는 길과, 무엇을 어떤 차례로 보여 줬는지
  const moved = typed && memo.here ? `<p class="hint s moved">${esc(region.name)}에서 찾았어요. <button type="button" class="b t" data-a="spot">다른 동네예요</button></p>` : "";
  const after = () => { if (!asks || !list.length) return moved; const href = alt && way(alt.shop, region.name).map; return `${alt ? (demo ? `<button type="button" class="b second" data-a="alt-ask">고른 곳, 예시 지도로 확인하기</button>` : `<a class="b second" data-a="alt-ask" href="${esc(href)}" target="_blank" rel="noopener">고른 곳, 지도에서 확인하기</a>${from2([alt.shop], region.slug, meta.week)}`) : ""}${moved}<p class="hint s rule">${esc(RULE(demo ? "예시 가게" : list[0].other ? list[0].zone : memo.zone ?? s.zone ?? region.name, when.time))}${list[0].other ? ` ${esc(memo.zone ?? s.zone)}에는 맞는 곳이 없어서 다른 시를 보여 줘요.` : ""}</p>`; };
  // 자주 안 쓰는 것은 한곳에 접어 둔다
  const fix = (extraHtml = "") => `<details class="fix"${mine && memo.shut ? " open" : ""}><summary>고치기</summary>${memo.shut || (memo.open && !mine) ? chips() : ""}${extraHtml}<div class="r">${pages > 1 && asks && (memo.shut || memo.stuck) ? link("more", "다른 곳 더 보기") : ""}${link("redo", "다시 답하기")}${link("pick", "다른 가게")}</div></details>`;
  const peek = () => `<details class="peek"><summary>보낼 말 미리 보기</summary>${say()}</details>`;

  const guess = said.k === "open" ? said.close : null;
  if (memo.asked && !memo.open && !memo.got && !memo.shut) {
    const hour = hourWord(o.time), op = (a, t, x) => `<button type="button" class="op" data-a="${a}"${x ? ` data-x="${esc(x)}"` : ""}>${t}</button>`;
    if (mine) return `${big(["확인해 보니", "어때요?"], { name })}<div class="do"><p class="hint">${esc(day)} ${esc(when.time)}에 여는지 이미 알아봤다면 그대로 눌러 주세요. 무엇으로 확인했는지는 다음 화면에서 골라요.</p><div class="ops">${op("open", `${hour}에 열어요`) + op("shut", `${hour}엔 안 열어요`)}</div><div class="r"><a class="b t" data-a="ask" data-by="map" href="${esc(w.map)}" target="_blank" rel="noopener">아직이에요, 지도에서 볼래요</a>${link("pick", "다른 가게")}</div></div>`;
    return `${big([phone ? "전화로 뭐래요?" : "지도에 뭐래요?"], { name, demo })}<div class="do">${demo ? `<p class="hint">진짜 지도 대신 보는 예시예요. 영업시간 <b>${esc(hoursText(s.said[0]))}</b>. 여기에 ${esc(when.time)}${/반$/.test(when.time) ? "이" : "가"} 들어 있나요?</p>` : phone ? "" : `<p class="hint">지도에 적힌 ${esc(day)} 영업시간에 ${esc(when.time)}${/반$/.test(when.time) ? "이" : "가"} 들어 있나요?${said.k === "open" && said.close ? ` AI 답에는 ${esc(said.close)}까지라고 적혀 있어요.${gr(s, region.slug)}` : ""}</p>`}
<div class="ops">${!phone && guess ? op("open", `${guess}까지 연대요`, guess) + op("open", "여는데 시간은 달라요") + op("shut", `${hour}엔 안 열어요`) + op("none", "시간이 안 나와요") : phone ? op("open", `${hour}에 연대요`) + op("shut", `${hour}엔 안 연대요`) + op("none", "안 받아요") : op("open", `${hour}에 열어요`) + op("shut", `${hour}엔 안 열어요`) + op("none", "시간이 안 나와요")}</div>
<div class="r">${phone || sample ? "" : `<a class="b t" href="${esc(memo.how === "again" ? w.again : w.map)}" target="_blank" rel="noopener">지도 다시 열기</a>`}${link("pick", "다른 가게")}</div></div>`;
  }
  const day0 = today ?? ymd(new Date()), chg = changeWord(memo.prev, memo, day0), change = chg ? `<p class="hint chg">${chg}</p>` : "";
  // 받은 답이 어제까지 본 것이고 약속이 오늘이면, 확인한 때와 지금 할 일을 맨 앞에 둔다. 안 연다는 답은 안 갈 곳이라 묻지 않는다.
  const stale = memo.got && !memo.past && !memo.shut && isOld(memo, o, now);
  const old = stale ? `<div class="old"><p class="hint"><b>${oldWord(seenOf(memo), day0)}</b> <span>${oldAsk(seenOf(memo))}</span></p>${demo ? '<button type="button" class="b go" data-a="recheck">예시 지도로 다시 보기</button>' : `<a class="b go" data-a="recheck" href="${esc(w.map)}" target="_blank" rel="noopener">지도에서 다시 보기</a>`}</div>` : "";
  // 답장 주소로 들어온 친구. 보낸 사람이 확인한 결과를 그대로 보여 주고, 직접 볼 길과 그날 다시 볼 길을 준다.
  if (memo.got) return `${big(memo.past ? ["지난 약속이에요."] : memo.open ? at("열어요.") : memo.shut ? at("안 열어요.") : ["아직 몰라요."], { name, demo })}<div class="do">${change}${old}${memo.stuck && !memo.past ? `<p class="hint nobody">${NOBODY}</p>` : ""}<p class="hint by1"><span class="u">보낸 사람이 <span class="nb">${esc(memo.got)} ${esc(memo.at)}에</span></span> <span class="u">${tie(`${BY[memo.by].did} 적었어요.`)}</span></p>${say()}<p class="tip">${br(demo ? "답장이 이렇게 가요. 가게는 지어낸 예시예요." : "단톡방에서 받은 답장이에요.")}</p>
${memo.past ? `<button type="button" class="b go" data-a="again">오늘 다시 확인하기</button><div class="r">${link("pick", "다른 가게 보기")}</div>` : `${demo ? `<button type="button" class="b ${stale ? "second" : "go"}" data-a="pick">진짜 카페 확인하기</button>` : `${stale ? "" : `<a class="b go" href="${esc(w.map)}" target="_blank" rel="noopener">나도 지도에서 보기</a>`}${alt ? `<a class="b second" href="${esc(way(alt.shop, region.name).map)}" target="_blank" rel="noopener">답장에 적힌 다른 곳도 지도에서 보기</a>` : ""}`}
<div class="r">${memo.shut || o.date < today ? "" : isHung ? `<span>${keeps === false ? "이 창에서만 걸려 있어요. 닫으면 사라져요." : "약속을 걸어 뒀어요."}</span>` : link("hang", "이 약속 걸어 두기")}${demo ? "" : link("pick", "다른 가게 보기")}</div>`}${from2([s, alt?.shop], region.slug, meta.week)}</div>`;
  if (memo.shut) return `${big(at("안 열어요."), { name, demo })}<div class="do">${change}${plan()}${say()}${copy(true)}${from2([s], region.slug, meta.week)}${after()}${fix()}</div>`;
  if (memo.open) {
    const mm = (t) => { const [a, b] = String(t).split(":").map(Number); return a * 60 + b; }, left = /^\d\d:\d\d$/.test(memo.last ?? "") ? mm(memo.last) - mm(o.time) : 999, till = hoursAfter(o.time), what = phone ? "마지막 주문" : "몇 시까지";
    return `${big(at("열어요."), { name, demo })}<div class="do">${change}${from()}${say()}${copy(true)}${mine ? chips() : ""}${left < 120 ? `<p class="hint s warn">만나고 ${left < 60 ? `${left}분` : `${Math.floor(left / 60)}시간${left % 60 ? " 반" : ""}`} 뒤에 닫아요.</p>` : ""}${versus(memo, said) ? `<p class="hint s">${esc(versus(memo, said))}${gr(s, region.slug)}</p>` : ""}${from2([s], region.slug, meta.week)}
<details class="more"${phone || memo.seat || o.n || (!memo.last && said.close) ? " open" : ""}><summary>더 적기: ${what}${memo.seat ? "" : ", 자리"}</summary><label class="till"><span>${what}</span><select data-s="last"><option value="">적기</option>${[...new Set([...(memo.last ? [memo.last] : []), ...till])].map((t) => `<option${t === memo.last ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
${memo.seat ? "" : `<div class="till"><span>자리</span><select data-s="n" aria-label="몇 명"><option value="0">몇 명</option>${opts(SIZES.map((n) => [n, `${n}명`]), o.n)}</select><button type="button" class="b sm" data-a="seat">있대요</button><button type="button" class="b sm" data-a="full">없대요</button></div>`}</details>
<div class="r">${isHung ? `<span>약속을 걸어 뒀어요.</span>` : link("hang", "이 약속 걸어 두기")}${sample ? "" : `<a class="b t" href="${esc(memo.how === "again" ? w.again : w.map)}" target="_blank" rel="noopener">지도에서 길 보기</a>`}</div>${fix()}</div>`;
  }
  if (memo.stuck && typed && !memo.town && !memo.here && !spot?.ask) return `${big(["어느 동네", "가게예요?"], { name })}<div class="do"><p class="hint">지도에서 이름만으로 찾았어요. 동네나 역 이름을 넣으면 같은 이름의 다른 가게와 덜 섞여요.</p><label class="find where"><input id="town" type="text" placeholder="예: 망원동, 대전역" aria-label="동네나 역 이름" autocomplete="off" enterkeyhint="search" maxlength="20"></label><p id="need" role="alert"></p>
<a class="b go" data-a="ask" data-by="town" href="${esc(w.map)}" target="_blank" rel="noopener">동네를 넣고 지도에서 다시 보기</a>${copy(false)}${peek()}<div class="r">${link("redo", "다시 답하기")}${link("pick", "다른 가게")}</div></div>`;
  if (memo.stuck) return `${big(["아직 몰라요."], { name, demo })}<div class="do">${change}${plan()}${say()}${copy(true)}${from2([s], region.slug, meta.week)}${after()}${fix(ways.map(([by, href, text]) => go(by, href, text)).join(""))}</div>`;
  const full = name === s.name ? "" : `<li>${esc(s.name)}</li>`;
  return `${big(at("열까요?"), { name, demo })}<div class="do">${memo.prev ? `<p class="hint chg">${oldWord(memo.prev, day0, memo.prev.told ? "보낸 사람이 " : "")} ${oldAsk(memo.prev)}</p>` : ""}${log}<ul class="notes">${demo ? `<li>답장 만드는 순서를 보여 주려고 지어낸 가게예요. AI가 추천한 곳이 아니에요.</li><li>예시 영업시간: <b>${esc(hoursText(s.said[0]))}</b></li>` : s.own ? `<li>${s.id.startsWith("직접-") ? "AI 추천 목록에는 없는 가게예요. 지도에서 바로 확인해요." : "이번 주 AI 답에서는 빠진 가게예요. 지도에서 확인하면 돼요."}</li>` : ""}${full}${heard(s, said, o, region.slug)}${s.own ? "" : `<li>최근 네 주 AI 답 ${s.trials}개 중 ${s.mentions}개에 나왔어요. <a href="${sourceUrl(s, region.slug)}">GenRank.com 원본</a> <small>${short(meta.week)} 측정</small></li>`}${demo ? "" : `<li>${s.permit?.status === "unchecked" ? `${meta.permitLooked && !s.own && s.permit.looked !== false ? "영업 신고 자료에서 확실히 찾지 못했어요. " : ""}폐업했는지는 지도에서 함께 봐 주세요.` : `폐업·휴업 신고가 없어요. 그날 여는지는 따로 확인해야 해요. <small>${short(meta.permitAsOf)} 자료</small>`}</li>`}${s.rest && !s.rest.unread ? `<li>쉬는 날: ${esc(s.rest.text)} <small>${esc(s.rest.source)} ${esc(short(s.rest.asOf))}</small></li>` : ""}${h ? `<li>${esc(day)}은 ${esc(h.name)}이라 쉬는 가게가 많아요.</li>` : ""}</ul>
${ways.map(([by, href, text], i) => go(by, href, text, i === 0)).join("")}
<div class="r">${isHung ? `<span>${keeps === false ? "이 창에서만 걸려 있어요. 닫으면 사라져요." : "걸어 뒀어요. 그날 여기서 확인하세요."}</span>` : link("hang", `${o.date === (today ?? "") ? "나중에" : "그날"} 확인하게 걸어 두기`)}${demo ? "" : link("me", "이미 확인했어요")}${link("pick", "다른 가게")}</div></div>`;
}
// AI가 이 가게의 시간을 뭐라고 적었는지. 확인하러 가기 전에 견줄 것이 된다.
function heard(s, said, o, region) {
  const who = (s.ais ?? []).map((i) => AIS[i]);
  if (!who.length) return "";
  if (!s.said?.length) return `<li class="ai">이 가게를 추천한 ${who.length > 1 ? `AI ${who.length}곳 모두` : esc(who[0])}${who.length > 1 ? "" : { "네이버 AI 브리핑": "은", "네이버 AI 탭": "은" }[who[0]] ?? "는"} <b>여닫는 시간은 안 적었어요.</b></li>`;
  return s.said.map((h) => `<li class="ai">${esc(AIS[h.by])} 답에는 <b>${esc(hoursText(h)).split(", ").map((x, i, l) => `<span class="u">${x}${i < l.length - 1 ? "," : ""}</span>`).join(" ")}</b>${gr(s, region)}</li>`).join("") + (said.k === "shut" ? `<li class="ai"><b>${esc(hourWord(o.time))}엔 안 여는 시간으로 적혀 있어요.</b></li>` : said.part ? `<li class="ai"><b>${esc(said.t.replace("안 적힘", "시간이 안 적혀 있어요."))}</b></li>` : "");
}
// 확인한 시간이 AI가 적은 것과 같았는지
function versus(memo, said) {
  if (!memo.open || memo.by !== "map" || memo.now.demo) return "";
  if (said.k === "shut") return "AI 답에는 안 연다고 적혀 있었어요. 확인하길 잘했어요.";
  if (said.k === "none" && memo.now.ais?.length) return "AI 답에 없던 시간을 찾았어요.";
  return !said.close || !memo.last ? "" : memo.last === said.close ? "AI가 적은 시간과 같았어요." : `AI는 ${said.close}까지라고 적었어요. 지도와 달라요.`;
}
const eun = (w) => { const k = String(w).at(-1).charCodeAt(0) - 44032; return k >= 0 && k <= 11171 && k % 28 === 0 ? "는" : "은"; };
// 받침이 있으면 "으로", 없거나 ㄹ이면 "로"
const ro = (c) => { const k = c.charCodeAt(0) - 44032; return k < 0 || k > 11171 ? "로" : [0, 8].includes(k % 28) ? "로" : "으로"; };

const md = (d) => { const [y, m, x] = String(d).split("-").map(Number); return m ? `${m}/${x}(${"일월화수목금토"[new Date(y, m - 1, x).getDay()] ?? ""})` : ""; };
function hung({ up, past }, { cal = true, keeps = true, regions = [] } = {}) {
  // 묵은 답은 한 번에 지도까지 간다. 예시 가게는 지도가 없어서 예시 지도로 간다.
  const again = (x) => (x.id === DEMO || x.id.startsWith(DEMO2) ? `<button type="button" class="b sm hot" data-check="${key(x)}">예시 지도로 다시 보기</button>` : `<a class="b sm hot" data-check="${key(x)}" href="${esc(way({ id: x.id, name: x.name }, regions.find((r) => r.slug === x.region)?.name ?? "").map)}" target="_blank" rel="noopener">지도에서 다시 보기</a>`);
  const word = (x) => ({
    day: seenAt(x) ? `${oldWord(seenAt(x), x.today, x.checked ? "" : "보낸 사람이 ")} ${oldAsk(seenAt(x))}` : "오늘이에요. 아직 확인 전이에요",
    wait: "그날이 되면 확인하세요",
    early: seenAt(x)?.k === "n" ? `보낸 사람이 ${agoWord(seenAt(x).on, x.today)} ${seenAt(x).at}에는 답을 못 찾았어요${x.date === x.today ? "" : ". 그날 확인하세요"}` : x.date === x.today ? `${agoWord(seenAt(x)?.on ?? x.today, x.today)} ${seenAt(x)?.at}에 ${x.checked ? "" : "보낸 사람이 "}확인했어요` : `${md(seenAt(x)?.on)}에 ${x.checked ? "미리" : "보낸 사람이"} 확인했어요. 그날 한 번 더 확인하세요`,
    done: `${x.checked?.at} ${BY[x.checked?.by]?.by ?? "지도로"} 확인했어요${x.checked?.last ? `, ${lastWord(x.checked.by, x.checked.last)}` : ""}`,
  })[x.state];
  const row = (x, body, btn) => `<li class="s-${x.state}"><b>${esc(x.name)}</b><span class="d">${esc(md(x.date))} ${esc(x.time)} ${x.state === "past" ? "" : badge(x.state === "done" ? "yes" : "wait")}</span><span class="d"><span>${br(body)}</span></span><span class="acts">${btn}</span></li>`;
  const key = (x) => esc(`${x.region}/${x.id}/${x.date}`);
  return `${up.length ? `<h2>${up.some((x) => x.state === "day") ? "오늘 약속이 있어요" : "걸어 둔 약속"}</h2><ul class="list">${up.map((x) => row(x, word(x), `${x.state === "done" ? "" : x.state === "day" && seenAt(x) ? again(x) : `<button type="button" class="b sm${x.state === "day" ? " hot" : ""}" data-open="${key(x)}">${x.state === "day" ? "지금 확인" : "열어 보기"}</button>`}${cal && x.state !== "done" ? `<button type="button" class="b t" data-cal="${key(x)}">달력 알림</button>` : ""}<button type="button" class="b t" data-drop="${key(x)}">빼기</button>`)).join("")}</ul>` : ""}
${past.length ? `<h2>지난번에 확인한 곳</h2><ul class="list">${past.map((x) => row(x, `${BY[x.checked.by]?.by ?? "지도로"} 확인하고 갔어요`, `<button type="button" class="b sm" data-again="${key(x)}">또 가기</button><button type="button" class="b t" data-drop="${key(x)}">빼기</button>`)).join("")}</ul>` : ""}
${up.length || past.length ? `<p class="fine">${keeps ? "이 기기에만 남아요." : "이 브라우저는 저장이 막혀 있어서, 창을 닫으면 사라져요. 달력 알림을 받아 두세요."}</p>` : ""}`;
}

const pct = (a, b) => Math.round((a / b) * 100), won = (n) => n.toLocaleString("ko-KR");
const changed = (a) => `<h2 class="next">네 주 내내 나온 이름은 ${pct(a.every, a.names)}%</h2>
<p>GenRank.com이 매주 한 번씩 네 주 동안 같은 질문을 한 답을 세어 보니, AI 한 곳이 부른 이름 ${won(a.names)}개 가운데 ${won(a.once)}개(${pct(a.once, a.names)}%)는 한 번만 나왔고 네 주 모두 나온 이름은 ${won(a.every)}개였어요. 약속 날 다시 물으면 다른 가게가 나오기 쉬워요. 고른 가게를 걸어 두고, 그날 그 가게를 확인하세요.</p>
<p class="fine">${a.from && a.to ? `${esc(a.from)}부터 ${esc(a.to)}까지, ` : ""}AI마다 따로 셌어요. 같은 가게도 이름이 다르게 적히면 따로 셌어요. 횟수는 맛이나 인기의 순위가 아니에요.</p>`;
function grid(sig, t) {
  const say = ["둘 다 없음", "확인하라고 함", "번호를 적음", "확인하라고 하고 번호도 적음"];
  return `<h2>확인하라는 답은 ${t.ask}개, 전화번호를 적은 답은 ${t.phone}개</h2>
<p>GenRank.com이 동네 ${sig.regions.length}곳에서 AI ${sig.ais.length}곳에 “카페 추천해 줘”를 물은 답 ${t.answers}개를 셌어요.${t.every.length ? ` ${esc(t.every.join(", "))}는 모든 동네에서 가기 전에 확인하라고 했어요.` : ""}</p>
${sig.before ? `<p class="fine">지난주(${short(sig.before.week)})에는 답 ${sig.before.answers}개 중 확인하라는 답이 ${sig.before.ask}개, 번호를 적은 답이 ${sig.before.phone}개였어요.</p>` : ""}
<div class="scroll"><table class="grid"><thead><tr><th scope="col">동네</th>${sig.ais.map((e) => `<th scope="col">${esc(e)}</th>`).join("")}</tr></thead><tbody>${sig.regions.map((r) => `<tr><th scope="row"><a href="${questionUrl(sig.leaf, r.slug)}">${esc(r.name)}</a></th>${[...r.cells].map((c) => (c === "-" ? "<td>답 없음</td>" : `<td><i class="c${c}" role="img" aria-label="${say[c]}">${{ 0: "", 1: icon("v"), 2: "번호", 3: "번호" }[c]}</i></td>`)).join("")}</tr>`).join("")}</tbody></table></div>
<p class="key"><span><i class="c1">${icon("v")}</i>가기 전에 확인하라고 한 답</span><span><i class="c3">번호</i>전화번호도 적은 답</span><span><i></i>둘 다 없는 답</span></p>
<p class="fine">${esc(sig.week)}에 측정한 한 주만 셌어요. 답 글에 적힌 것만 셌고, 링크를 눌러야 나오는 번호는 넣지 않았어요. 동네 이름을 누르면 GenRank.com 원본 질문이 열려요.</p>${sig.again ? changed(sig.again) : ""}`;
}

// 첫 화면 아래에 두는 근거 한 덩어리. 표 전체는 자료 페이지에 있다. q는 silence(), checked는 사람이 맞춰 본 결과 문장(없으면 안 나온다)
// 카페 하나가 팻말 하나. 스물다섯씩 줄을 바꾼다. AI끼리 같은 크기라 추천한 수도 눈으로 견줄 수 있다.
const PIP = 25, block = (n) => { const f = Math.floor(n / PIP), r = n % PIP; return `${f ? `M0 0H${PIP * 12}V${f * 12}H0z` : ""}${r ? `M0 ${f * 12}h${r * 12}v12H0z` : ""}`; };
const pips = (named, told) => `<svg class="pips" viewBox="0 0 ${PIP * 12} ${Math.ceil(named / PIP) * 12}" aria-hidden="true"><path d="${block(named)}" fill="url(#pip0)"/>${told ? `<path d="${block(told)}" fill="url(#pip1)"/>` : ""}</svg>`;
const pipDefs = '<svg class="defs" aria-hidden="true"><pattern id="pip0" width="12" height="12" patternUnits="userSpaceOnUse"><rect x="1.7" y="2.7" width="8.6" height="7.6" rx="2.2" fill="none" stroke="#12166e" stroke-width="1"/></pattern><pattern id="pip1" width="12" height="12" patternUnits="userSpaceOnUse"><rect x="1.2" y="2.2" width="9.6" height="8.6" rx="2.6" fill="#12166e" stroke="none"/></pattern></svg>';
// 달랐던 가게. 가게가 틀린 것이 아니라 AI 답과 지도가 다른 것이라고 먼저 말한다.
const differed = (v) => (v?.shops.length ? `<details class="diff" open><summary>달랐던 ${v.shops.length}곳</summary><p>가게가 아니라 AI가 적은 시간이 지도와 달랐어요. 지도는 ${short(v.seen)}에 사람이 봤고, 그 사이 가게가 시간을 바꿨을 수도 있어요.</p><ul>${v.shops.map((x) => `<li><a href="${esc(x.url)}">${esc(x.name)}</a><span class="ai1">AI 답 ${esc(x.ai)}${x.src ? ` <a class="gr" href="${esc(x.src)}" target="_blank" rel="noopener" aria-label="${esc(x.name)}, GenRank.com 원본">GenRank.com 원본</a>` : ""}</span><span>지도 <b>${esc(x.map)}</b></span></li>`).join("")}</ul></details>` : "");
function why(sig, t, hereHtml, more, q, checked, diff) {
  if (!q?.shops) return `<h2>AI 답 ${t.answers}개 중 ${t.ask}개가 가기 전에 확인하라고 했어요</h2><p id="here">${hereHtml}</p><p>${more}</p>`;
  return `<div class="ev"><div class="ev1"><h2><span>AI 둘 이상이 추천한 카페 ${q.many}곳, 시간을 서로 맞춰 볼 수 있는 곳은</span> <strong>${q.two}곳</strong></h2>
<p class="two">여닫는 시간이 적힌 곳은 ${q.many}곳 가운데 <b>${q.manyTold}곳</b>이고, ${q.two ? `그중 ${q.solo}곳은` : "모두"} AI 한 곳만 시간을 적었어요.</p></div>
<div class="ev2">${pipDefs}<h3>AI마다 추천한 카페와 <span class="nb">시간을 적은 카페</span></h3><p class="key2"><span><i class="on"></i>시간을 적음</span><span><i></i>추천만 함</span></p>
<ul class="who">${[...q.by].sort((a, b) => b.told / (b.named || 1) - a.told / (a.named || 1) || b.named - a.named).map((x) => `<li><b>${esc(x.name)}</b><span>${x.named}곳 중 <b>${x.told}곳</b></span>${pips(x.named, x.told)}</li>`).join("")}</ul><p class="origs"><span>GenRank.com 원본 질문 ${short(sig.week)}:</span> ${sig.regions.map((r) => `<a href="${questionUrl(sig.leaf, r.slug)}" target="_blank" rel="noopener">${esc(r.name)}</a>`).join(" ")}</p>${checked ? `<h3 class="seen">사람이 지도와 맞춰 본 결과</h3><p class="two">${esc(checked)}</p>${differed(diff)}` : ""}</div></div>
<details class="how2"><summary>어떻게 셌는지 자세히 보기</summary><div>
<p>나머지 ${q.many - q.manyTold}곳은 여러 AI가 추천했는데도 시간이 없어요. AI 한 곳만 추천한 가게까지 더하면 카페 ${q.shops}곳 가운데 ${q.told}곳에만 여는 시간과 닫는 시간이 다 적혀 있어요.${q.from ? ` 여는 시간만 적힌 곳이 ${q.from}곳` : ""}${q.day ? `${q.from ? "," : ""} 특정한 날의 시간만 적힌 곳이 ${q.day}곳` : ""}${q.from || q.day ? " 더 있어요." : ""}</p>
<p>AI 답 ${t.answers}개 중 ${t.ask}개는 가기 전에 확인하라고 했어요. 여기서는 그 확인을 하고, 본 그대로 단톡방에 답장해요.</p>
${sig.again ? `<p>약속 날 AI에 다시 물으면 가게가 바뀌기 쉬워요. 네 주 동안 같은 질문을 했을 때 매주 나온 이름은 ${pct(sig.again.every, sig.again.names)}%였고, 이번 주에 새로 나온 이름이 ${q.fresh}곳이에요.</p>` : ""}
<p>GenRank.com이 동네 ${sig.regions.length}곳에서 “카페 추천해 줘”라고 물은 답을 ${short(sig.week)}에 측정했고, 우리는 답 글에 적힌 여닫는 시간만 셌어요.${q.noday ? ` ${q.noday}곳은 무슨 요일의 시간인지 안 적혀서 매일로 봤어요.` : ""} 링크를 눌러야 나오는 시간은 넣지 않았어요. 이름이 조금 다른 같은 가게는 따로 셌을 수 있어요.</p>
<p id="here">${hereHtml}</p></div></details><p class="data">${more}</p>`;
}

// 가게 하나에 대해 자료가 말하는 것 전부. 빌드가 가게 쪽에 글로 넣고, 화면에서 가게를 옮길 때도 이것으로 다시 적는다.
const permitWord = (s, meta) => (s.permit?.status === "open" ? `이름과 동네를 맞춰 보니 폐업이나 휴업 신고가 없어요. 신고가 있다고 그날 문을 여는 것은 아니에요.` : s.permit?.status !== "unchecked" ? "같은 가게의 신고인지 확정하지 못했어요. 문을 닫았다는 뜻은 아니에요. 지도에서 확인해 주세요." : s.permit.looked === false ? "이번 주에 새로 나온 이름이라 아직 맞춰 보지 않았어요." : "이름과 동네로는 확실히 찾지 못했어요. 문을 닫았다는 뜻은 아니에요.");
const aiSaid = (s, i) => { const h = s.said.find((x) => x.by === i); return h ? `추천, ${hoursText(h)}` : s.ais.includes(i) ? "추천, 시간은 안 적음" : `추천 ${"목록에 없음".replace(" ", NB)}`; };
function about(s, region, meta, sig, base) {
  const others = region.shops.filter((x) => x.id !== s.id && isTold(x) && ["open", "unchecked"].includes(x.permit?.status)).slice(0, 6), at = (x) => `${base}s/${encodeURIComponent(x.id)}/`;
  return `<h2>${esc(s.name)}, AI마다 적은 시간</h2>
<dl class="ais">${sig.ais.map((n, i) => `<div${s.said.some((h) => h.by === i) ? ' class="on"' : ""}><dt>${esc(n)}</dt><dd>${esc(aiSaid(s, i))}${aiSaid(s, i).startsWith("추천,") ? gr(s, region.slug) : ""}</dd></div>`).join("")}</dl>
<p>AI 답에 적힌 것을 옮긴 것이라 실제 영업시간과 다를 수 있어요. 가기 전에 지도나 가게에 확인하세요.</p>
<h3>AI 답에 나온 횟수</h3><p>${sig.again?.from ? `${short(sig.again.from)}부터 ${short(sig.again.to)}까지 ` : ""}네 주 동안 “${esc(region.name)} 카페” 질문에 나온 AI 답 ${s.trials}개 중 ${s.mentions}개에 나왔어요. 맛이나 인기의 순서는 아니에요.</p>
<h3>영업 신고</h3><p>${permitWord(s, meta)} <small>행정안전부 인허가 자료 <span class="nb">${esc(meta.permitAsOf)} 기준</span></small></p>
<h3>원본</h3><p>출처: GenRank.com ${esc(meta.week)} 측정. <a href="${sourceUrl(s, region.slug)}">이 가게의 원본</a>, <a href="${questionUrl(sig.leaf, region.slug)}">${esc(region.name)} 카페 질문의 원본</a></p>
${others.length ? `<h3>${esc(region.name)}에서 <span class="nb">시간이 적힌</span> <span class="nb">다른 카페</span></h3><ul class="near">${others.map((x) => `<li><a href="${at(x)}">${esc(x.name)}</a></li>`).join("")}</ul>` : ""}
<p><a href="${base}r/${region.slug}/">${esc(region.name)} 카페 모두 보기</a> · <a href="${base}#data">자료와 답장이 만들어지는 순서</a></p>`;
}
// 스크립트가 없을 때 가게 쪽의 무대. 스크립트가 켜지면 slip()이 같은 자리를 채운다.
const front = (s, region, meta) => `${big(isTold(s) ? ["그 시간에", "열어요?"] : s.said.length ? ["시간은", "일부만 있어요."] : ["AI 답에", "시간이 없어요."], { name: mapName(s.name).bare })}<div class="do"><ul class="notes">${heard(s, {}, {}, region.slug)}<li>최근 네 주 AI 답 ${s.trials}개 중 ${s.mentions}개에 나왔어요. <a href="${sourceUrl(s, region.slug)}">GenRank.com 원본</a> <small>${short(meta.week)} 측정</small></li><li>영업 신고: ${permitWord(s, meta)} <small>${short(meta.permitAsOf)} 자료</small></li></ul><a class="b go" href="${esc(way(s, region.name).map)}" target="_blank" rel="noopener">지도에서 보기</a></div>`;
// 동네 쪽 아래에 두는 전체 목록
const area = (region, meta, sig, base, regions) => `<h2>${esc(region.name)} 카페 ${region.shops.length}곳에 적힌 시간</h2><p>${here(sig, region.slug)}</p><ul class="list steps">${region.shops.map((s) => `<li><b><a href="${base}s/${encodeURIComponent(s.id)}/">${esc(s.name)}</a></b> <span>${s.said.length ? s.said.map((h) => `${esc(sig.ais[h.by])}: ${esc(hoursText(h))}`).join(" / ") : esc(unsaid(s).t)}</span>${gr(s, region.slug)}</li>`).join("")}</ul><p class="fine">출처: <a href="${questionUrl(sig.leaf, region.slug)}">GenRank.com 원본 질문</a> ${short(meta.week)} 측정. <a href="${base}#data">자료와 답장이 만들어지는 순서</a></p>${areas(base, regions)}`;
const areas = (base, regions) => `<h2 class="next">다른 동네</h2><p class="towns">${regions.map((r) => `<a href="${base}r/${r.slug}/">${esc(r.name)}</a>`).join("")}</p>`;

function permits(regions) {
  const all = regions.flatMap((r) => r.shops), n = (f) => all.filter(f).length;
  return { shops: all.length, open: n((s) => s.permit?.status === "open"), out: n((s) => !["open", "unchecked"].includes(s.permit?.status)), lost: n((s) => s.permit?.status === "unchecked" && s.permit.looked !== false), later: n((s) => s.permit?.looked === false), tel: n((s) => s.tel) };
}
const steps = (c) => `<h2>답장이 만들어지는 순서</h2><ul class="list steps">${[
  "GenRank.com API에서 AI 여섯 곳이 동네 질문에 답한 글과 가게 이름을 받아요.",
  "AI 답 글에 적힌 여닫는 시간을 숫자로 읽어 팻말에 적어요. 한 줄에 여러 가게가 나오거나 누구의 시간인지 헷갈리면 읽지 않고 안 적은 것으로 둬요. 답 글은 저장하지 않아요.",
  "지도 앱에 적힌 영업시간에 약속 시각이 들어 있는지 봐요. 지도에 적힌 시간은 가져와 저장하지 않고, 쓰는 사람이 직접 보고 누른 것만 적어요. 지도의 시간도 틀릴 수 있어서, 언제 무엇으로 확인했는지 함께 적어요.",
  "누른 답이 그대로 단톡방에 보낼 글이 돼요. 확인한 것과 아직 모르는 것을 나눠 적어요.",
  "안 열거나 모르겠으면 대신 갈 곳을 세 곳까지 나란히 보여 줘요. 같은 동네에서 약속 시각에 연다고, 닫을 때까지 한 시간 이상 남는다고 AI가 적은 곳이에요. 거리를 알면 가까운 곳부터, 모르면 날마다 섞어서 보여 줘요. 순위가 아니에요. 고른 곳만 답장에 넣고, 그곳도 확인 전이라고 적어요. 맞는 곳이 없으면 없다고 말해요.",
  ...(c.tel ? [`공공 자료에 전화번호가 있는 가게 ${c.tel}곳에는 전화 단추가 더 있어요. 번호가 없어도 답장은 끝까지 만들어져요.`] : []),
  `마지막으로 행정안전부 인허가 자료에서 이름과 동네를 맞춰 봐요. ${c.open}곳은 영업 신고를 확인했어요. 신고가 있다고 오늘 문을 여는 것은 아니에요. ${c.out ? `폐업 기록이 나온 ${c.out}곳은 다시 확인할 때까지 벽에서 뺐고, ` : ""}${c.lost}곳은 확실히 찾지 못해서 가게 화면에 그렇게 적어요.${c.later ? ` 이번 주에 새로 나온 ${c.later}곳은 아직 맞춰 보지 않았어요.` : ""}`,
].map((x) => `<li>${x}</li>`).join("")}</ul><p class="crumb">확인한 기록은 쓰는 사람의 기기에만 남아요. 답장 주소에는 가게, 약속 시간, 확인한 결과가 들어 있어서 그 주소를 연 사람은 같은 답을 봐요.</p>`;
const foot = (meta, c) => `<p>출처: <a href="${GR}">GenRank.com</a> ${esc(meta.week)} 측정${meta.fetched ? `, ${short(meta.fetched)}에 API로 받음` : ""}</p><p>팻말의 시간은 AI 답에 적힌 것이라 틀릴 수 있어요. AI 답에 나온 횟수는 맛이나 인기가 아니에요.</p><p>영업 신고: 행정안전부 인허가 자료 ${esc(meta.permitAsOf)} 기준(공공데이터포털). 카페 ${c.shops}곳은 이렇게 나뉘어요. 신고를 확인한 ${c.open}곳, 자료에서 확실히 찾지 못한 ${c.lost}곳${c.out ? `, 폐업 기록이 나와 다시 확인할 때까지 벽에서 뺀 ${c.out}곳` : ""}${c.later ? `, 새로 나와 아직 안 맞춰 본 ${c.later}곳` : ""}.</p>`;
// GenRank 답을 동네마다 센 표(cells)에서: 답 수, 확인하라고 한 답, 번호를 적은 답, 모든 동네에서 확인하라고 한 AI
function totals(sig) {
  const all = sig.regions.flatMap((r) => [...r.cells]).filter((c) => c !== "-"), n = (set) => all.filter((c) => set.includes(c)).length;
  return { answers: all.length, ask: n("13"), phone: n("23"), every: sig.ais.filter((_, i) => sig.regions.every((r) => "13".includes(r.cells[i]))) };
}

export { EAR, streetOf, streetRows, street, lights, litWord, lit, winWord, winNote, hiDoor, doorsOf, OLD, agoWord, changeWord, isOld, oldWord, sameDate, seenAt, seenOf, stateOf as hungState, DOORS, RAPS, atWord, doorFoot, doorHead, doorScript, rapWord, recall, signHeard, signLine, front3, timeSize, proof, partOf, placeOf, from2, DEMO2, altPool, demoSpares, extra, spares, saysWord, farLine, BY, about, area, areas, front, permitWord, unsaid, DEMO, demoShop, labelOf, AIS, ANSWERS, D, DOW, FAR, GR, HOLIDAYS, HOW, ICON, KINDS, KO, NTH, OUT, SIZES, TIMES, TYPED, answer, ask, at, badge, big, board, changed, choices, cord, count, dayText, dayWord, dowName, emOf, esc, eun, fit, flat, foot, form, found, grid, hang, heard, here, hhmm, hourWord, hoursAfter, hoursText, hung, hydrate, icon, ics, icsEsc, isTold, keyOf, lastWord, legend, logLine, looks, mapName, md, meetWord, message, meters, mineOwn, missWord, notice, offWord, opts, own, pack, parseDate, parseRest, pct, permits, pick, planWord, questionUrl, questions, reply, restOn, ro, says, screen, seal, search, seatWord, share, sharePath, short, sign, silence, slip, soloWord, sourceUrl, start, stateOf, steps, tag, tagSign, timeWord, told, tone, totals, two, unpack, unseal, unshare, versus, way, whereWord, why, yesWord, ymd };
