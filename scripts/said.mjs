// AI 답 글에서 가게마다 적힌 여닫는 시간을 읽는다. 규칙만 쓰고, 헷갈리면 읽지 않는다.
// 읽는 순서: 줄마다 어느 가게 이야기인지 정한다 → 그 줄에서 요일과 시간을 읽는다 → 서로 다른 시간이 둘이면 버린다.
const DOW = "일월화수목금토", ALL = [0, 1, 2, 3, 4, 5, 6];
const flat = (x) => String(x).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// 줄 하나에 적힌 가게. 긴 이름을 먼저 지워서 "카페 곳"과 "곳"을 함께 세지 않는다. 두 글자 아래 이름은 굵은 글씨·표 칸·줄머리일 때만 센다.
function owners(line, shops) {
  let left = flat(line);
  const heads = [...line.matchAll(/\*\*(.+?)\*\*/g)].map((m) => flat(m[1])).concat(flat(line.replace(/^[\s>#*\-•|]*(\d+[.)])?\s*/, "").split(/[:：|(–—,]| - /)[0]));
  const found = [];
  for (const s of [...shops].sort((a, b) => flat(b.name).length - flat(a.name).length)) {
    const names = [...new Set([s.name, s.name.replace(/\([^)]*\)/g, " ")].map(flat))].filter(Boolean);
    const hit = names.find((n) => (n.length <= 2 ? heads.includes(n) : left.includes(n)));
    if (hit) { found.push(s); left = left.replaceAll(hit, " "); }
  }
  return found;
}

// 요일 말: "매일" "평일" "주말" "월~금" "토·일요일" "월요일". 없으면 null
function daysOf(text) {
  if (/매일|연중무휴|요일\s*무관/.test(text)) return ALL;
  const out = new Set();
  if (/평일/.test(text)) [1, 2, 3, 4, 5].forEach((d) => out.add(d));
  if (/주말/.test(text)) [6, 0].forEach((d) => out.add(d));
  text = text.replace(/([일월화수목금토])요일부터\s*([일월화수목금토])요일까지/g, "$1~$2요일");
  for (const m of text.matchAll(/(?<![가-힣])([일월화수목금토])(?:요일)?\s*[~∼～\-–]\s*([일월화수목금토])(?:요일)?(?![가-힣])/g)) {
    for (let a = DOW.indexOf(m[1]), b = DOW.indexOf(m[2]), i = 0; i < 7; i++, a = (a + 1) % 7) { out.add(a); if (a === b) break; }
  }
  for (const m of text.matchAll(/(?<![가-힣])([일월화수목금토](?:\s*[·,/]\s*[일월화수목금토])*)\s*요일/g)) for (const c of m[1]) if (DOW.includes(c)) out.add(DOW.indexOf(c));
  for (const m of text.matchAll(/(?<![가-힣])([일월화수목금토](?:\s*[·,/]\s*[일월화수목금토])+)(?=[은는엔]|[^가-힣]|$)/g)) for (const c of m[1]) if (DOW.includes(c)) out.add(DOW.indexOf(c));
  return out.size ? [...out].sort() : null;
}

const HALF = "오전|오후|아침|낮|저녁|밤|새벽|자정|정오";
const CLOCK = String.raw`(?:(익일|다음\s*날)\s*)?(${HALF})?\s*(?:(\d{1,2})(?::(\d{2})|\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?)?|(?<=자정|정오))`;
const RANGE = new RegExp(String.raw`${CLOCK}\s*(?:부터\s*|[~∼～–—\-]\s*)${CLOCK}`, "g");
// 가게가 여닫는 시간이 아닌 것. 이 말이 든 조각의 시간은 읽지 않는다.
const OTHER = /라스트\s*오더|주문\s*마감|마지막\s*주문|브레이크|준비\s*시간|런치|점심|디너|브런치|조식|해피\s*아워|예약|피크|붐비|혼잡|웨이팅|대기|추천\s*시간|방문하|도보|걸어서|차로|분\s*거리|주차|공연|클래스|체크/;

function minutes([next, half, h, m1, m2, ban], open) {
  if (h === undefined) return half === "자정" ? (open === undefined ? 0 : 1440) : half === "정오" ? 720 : null;
  let hour = +h; const min = +(m1 ?? m2 ?? (ban ? 30 : 0));
  if (hour > 28 || min > 59) return null;
  if (/오후|저녁/.test(half ?? "") && hour < 12) hour += 12;
  if (half === "낮" && hour < 6) hour += 12;
  if (half === "밤") hour = hour === 12 ? 24 : hour >= 6 && hour < 12 ? hour + 12 : hour < 6 ? hour + 24 : hour;
  if (half === "오전" && hour === 12) hour = 0;
  let t = hour * 60 + min;
  if (open !== undefined) {
    if ((next || half === "새벽") && t <= 720) t += 1440;
    else if (t === 0) t = 1440;
    else if (t <= open) {
      if (half) { if (half === "오전" && t <= 360) t += 1440; else return null; }
      else if (t <= 360) t += 1440; // 11:00~02:00
      else return null; // "11시~10시"는 밤 10시로 짐작하지 않는다
    }
    if (t <= open || t - open > 1440) return null;
  }
  return t;
}

// 한 줄에서 규칙과 쉬는 요일을 읽는다. held는 "평일" 같은 앞말만 있는 조각에서 넘어온 요일
function readLine(line) {
  const text = line.replace(/\*\*|__|`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\d),(?=\d)/g, "$1");
  const rules = [], off = new Set(); let unclear = false;
  // 요일이 바뀌는 자리와 문장에서 끊는다: "평일 08:00~22:00, 주말 10:00~22:00"
  for (const part of text.split(/[;|]|[.。]\s|,\s*(?=평일|주말|매일|[일월화수목금토](?:요일|\s*[~·\-]))|\/\s*(?=평일|주말|[일월화수목금토]요일)|\((?=[일월화수목금토](?:요일|\s*[·~]))|(?=\((?:라스트|주문|브레이크|마지막))|(?=(?:라스트\s*오더|브레이크))/)) {
    if (/휴무|쉬어|쉽니다|쉬는\s*날|휴점/.test(part) && !/무휴|휴무\s*없/.test(part)) {
      const d = daysOf(part.replace(/\d.*?[~∼～–\-].*?\d+(?::\d+|시)?/g, " "));
      if (/격주|[첫둘셋넷]째|공휴일|명절|설날|추석|임시|변동|다를|확인/.test(part)) { if (d) unclear = true; } else if (d && d.length < 7) d.forEach((x) => off.add(x));
      if (!/\d/.test(part)) continue;
    }
    if (OTHER.test(part)) continue;
    if (/24\s*시간/.test(part) && !/\d\s*[~∼～–\-]/.test(part)) { if (/영업|운영|오픈|연중|매일/.test(part)) rules.push({ days: daysOf(part) ?? ALL, open: 0, close: 1440, ...(daysOf(part) ? {} : { any: true }) }); continue; }
    const got = [];
    for (const m of part.matchAll(RANGE)) {
      const a = m.slice(1, 7), b = m.slice(7, 13);
      // 숫자만 있는 "2~3"은 시간이 아니다. 어느 한쪽에 시나 분, 자정·정오가 있어야 한다.
      if (!/\d{1,2}:\d{2}|시|자정|정오/.test(m[0]) || /^\s*(간|만원|천원|원|명|층|분|개|곳|%)/.test(part.slice(m.index + m[0].length))) continue;
      const bare = a[2] !== undefined && b[2] !== undefined && a[1] === "오전" && !b[1] && +b[2] <= 12;
      const open = minutes(a), close = open === null ? null : minutes(b, open);
      if (bare || open === null || close === null) { unclear = true; continue; }
      got.push({ open, close });
    }
    if (got.length > 1) { unclear = true; continue; }
    // "금·토 ~22:00", "금·토는 23시 마감": 닫는 시간만 다른 요일. 여는 시간은 앞에서 읽은 것을 쓰고, 앞의 규칙에서 그 요일을 뺀다.
    const only = !got.length && rules.length && daysOf(part.replace(/\d.*/, "")), end = only && (/[~∼～–]\s*(\d{1,2}):(\d{2})/.exec(part) ?? /(\d{1,2})\s*시()\s*(?:마감|까지)/.exec(part));
    if (end) {
      const last = rules.at(-1), close = minutes([undefined, undefined, end[1], end[2] || undefined], last.open);
      if (close === null) { unclear = true; continue; }
      for (const x of rules) x.days = x.days.filter((d) => !only.includes(d));
      rules.push({ days: only, open: last.open, close }); continue;
    }
    // 요일은 시간 앞뒤의 말에서만 읽는다
    if (got.length) { const d = daysOf(part.replace(RANGE, (x) => (/\d/.test(x) ? " " : x)).replace(/[일월화수목금토]요일(?:이|은|는|에)?\s*(?:정기\s*)?휴무/g, " ").replace(/[^\s(,]*\s*휴무/g, " ")); rules.push({ days: d ?? ALL, ...got[0], ...(d ? {} : { any: true }) }); }
  }
  return { rules: rules.filter((x) => x.days.length), off: [...off].sort(), unclear };
}

/** 답 글 하나와 그 답이 부른 가게들 → Map(가게 slug → { rules, off }) */
export function readHours(text, shops) {
  const found = new Map(), dropped = new Set(); let now = null, indent = 0;
  for (const line of String(text ?? "").normalize("NFC").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const who = owners(line, shops), deep = line.match(/^\s*/)[0].length;
    if (who.length > 1) { now = null; continue; }
    if (who.length === 1) { now = who[0]; indent = deep; }
    // 가게 이름이 없는 새 제목이나 새 번호가 나오면 앞 가게 이야기는 끝났다
    else if (/^\s*#/.test(line) || (/^\s*(\d+[.)]|\*\*[^*]+\*\*\s*$)/.test(line) && deep <= indent) || (/참고|주의|팁|공통|대부분|방문 전|가기 전/.test(line) && deep <= indent)) now = null;
    // 모르는 가게의 표 줄이나 같은 깊이의 새 항목이면 앞 가게 이야기가 아니다("영업시간: …" 같은 항목 이름은 앞 가게 것이다)
    else if (/^\s*\|/.test(line) || (/^\s*[*\-•]\s/.test(line) && deep <= indent && !/^\s*[*\-•]\s+\**\s*(영업|운영|시간|주소|위치|특징|메뉴|휴무|평일|주말|매일|오전|오후|추천|분위기|가격)/.test(line))) now = null;
    if (!now) continue;
    const r = readLine(line.replaceAll(now.name, " "));
    if (r.unclear) { dropped.add(now.slug); continue; }
    if (!r.rules.length && !r.off.length) continue;
    const old = found.get(now.slug) ?? { rules: [], off: [] };
    for (const x of r.rules) {
      const clash = old.rules.find((y) => y.days.some((d) => x.days.includes(d)));
      if (!clash) old.rules.push(x); else if (clash.open !== x.open || clash.close !== x.close) dropped.add(now.slug);
    }
    old.off = [...new Set([...old.off, ...r.off])].sort();
    found.set(now.slug, old);
  }
  for (const id of dropped) found.delete(id);
  // 쉬는 요일은 여는 요일에서 뺀다
  for (const v of found.values()) v.rules = v.rules.map((r) => ({ ...r, days: r.days.filter((d) => !v.off.includes(d)) })).filter((r) => r.days.length);
  return found;
}

const ASK = /(방문|출발|가시?기|이용|찾아가시?기)\s*(하시?기)?\s*전[^.\n]{0,60}(확인|문의|체크)|(확인|문의)(한|하신|해\s*보신)?\s*(뒤|후|다음)[^.\n]{0,15}(방문|가)|(영업|운영)\s*시간[^.\n]{0,40}(확인하|확인해|확인이|확인을|확인 ?필요|체크하)/;
const PHONE = /(?<!\d)(?:0\d{1,2}[)\-.\s]{1,2}\d{3,4}[\-.\s]\d{4}|1\d{3}-\d{4})(?!\d)/;
/** 답 하나를 한 글자로: 0 둘 다 없음, 1 확인하라고 함, 2 번호를 적음, 3 둘 다 */
export const cellOf = (text) => String((ASK.test(text) ? 1 : 0) + (PHONE.test(text) ? 2 : 0));
