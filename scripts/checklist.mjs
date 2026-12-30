// 사람 확인표. AI가 적은 영업시간이 실제와 같은지 사람이 보고 적는 표를 만들고, 채운 표를 센다. 자동으로 확인하지 않는다.
//   node scripts/checklist.mjs make  확인표_1220.csv   AI 둘 이상이 추천했고 시간이 적힌 가게를 뽑는다(있는 파일은 덮어쓰지 않는다)
//   node scripts/checklist.mjs count 확인표_1220.csv   '같음/다름'이 적힌 줄을 센다
// 채우는 칸: 실제 시간 / 본 곳(가게 공식 계정, 전화 등) / 본 때 / 같음·다름. 넷이 다 있어야 센다.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AIS, hoursText, isTold, short, told, way } from "../app/view.mjs";

const HEAD = ["번호", "가게", "동네", "시간을 적은 AI", "AI가 적은 시간", "측정 주", "지도 링크", "실제 시간", "본 곳", "본 때", "같음/다름"], FILL = HEAD.slice(7, 10);
/** 표에 넣을 가게. 화면의 '시간이 적힌 곳 26'과 같은 기준이다 */
export function rows(d, ids) {
  const no = new Map(ids.shops.map((x) => [x[1], x[0]]));
  return d.all.flatMap((r) => r.shops.filter((s) => new Set(s.ais).size > 1 && isTold(s)).map((s) => {
    const said = s.said.filter(told);
    return [no.get(s.id), s.name, r.name, said.map((h) => AIS[h.by]).join(" / "), said.map(hoursText).join(" / "), d.meta.week, way(s, r.name).map, "", "", "", ""];
  }));
}
// 표 프로그램이 계산식으로 읽을 수 있는 첫 글자는 앞에 '를 붙인다
const cell = (v) => { const s = String(v ?? ""), t = /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
export const toCsv = (list) => `\ufeff${[HEAD, ...list].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
/** 표 프로그램이 다시 저장한 파일도 읽는다: 따옴표 안의 쉼표와 줄바꿈, 앞의 BOM, 한글 엑셀의 CP949 */
export function readCsv(bytes) {
  let text; try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = new TextDecoder("euc-kr").decode(bytes); }
  const out = [[""]]; let quoted = false; text = text.replace(/^\ufeff/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = out.at(-1);
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true; else if (c === ",") row.push(""); else if (c === "\n") out.push([""]); else if (c !== "\r") row[row.length - 1] += c;
  }
  const [head, ...rest] = out.filter((r) => r.some((x) => x.trim())), lost = HEAD.filter((h) => !head?.includes(h));
  if (lost.length) throw new Error(`표에 없는 칸이 있어요: ${lost.join(", ")}`);
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
/** 채운 표를 센다. 덜 채웠거나 못 알아본 줄은 세지 않고 따로 알려 준다 */
export function count(list) {
  const seen = new Set(), n = { all: list.length, same: [], diff: [], empty: [], half: [], odd: [], twice: [] };
  for (const r of list) {
    const v = r["같음/다름"], filled = FILL.filter((k) => r[k]).length;
    if (seen.has(r["번호"])) { n.twice.push(r); continue; } seen.add(r["번호"]);
    if (!v && !filled) n.empty.push(r); else if (v && !["같음", "다름"].includes(v)) n.odd.push(r); else if (!v || filled < FILL.length) n.half.push(r); else (v === "같음" ? n.same : n.diff).push(r);
  }
  return n;
}
export function word(n, week) {
  const done = n.same.length + n.diff.length, names = (l) => l.map((r) => r["가게"]).join(", ");
  return [done ? `AI가 적은 영업시간을 사람이 확인한 ${done}곳 가운데 ${n.diff.length}곳이 달랐어요(${short(week)} 측정, 표에 있는 ${n.all}곳 중).` : `아직 확인한 곳이 없어요. 표에 있는 가게 ${n.all}곳.`,
    n.diff.length && `다른 곳: ${names(n.diff)}`, n.empty.length && `빈 줄 ${n.empty.length}곳`, n.half.length && `덜 채워서 안 센 줄: ${names(n.half)}`, n.odd.length && `'같음'이나 '다름'이 아니라서 안 센 줄: ${names(n.odd)}`, n.twice.length && `두 번 나와서 안 센 줄: ${names(n.twice)}`].filter(Boolean).join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what, file] = process.argv.slice(2), root = fileURLToPath(new URL("..", import.meta.url)), json = (p) => JSON.parse(readFileSync(root + p, "utf8")), d = json("data/genrank.json");
  try {
    if (!["make", "count"].includes(what) || !file) throw new Error("node scripts/checklist.mjs make|count 파일.csv");
    if (what === "make") {
      const list = rows(d, json("data/ids.json"));
      try { writeFileSync(file, toCsv(list), { flag: "wx" }); } catch (e) { throw e.code === "EEXIST" ? new Error(`${file}이 이미 있어요. 적어 둔 것을 지우지 않으려고 멈춰요. 다른 이름을 주세요`) : e; }
      console.log(`${file}: 가게 ${list.length}곳 · ${d.meta.week} 측정`);
    } else {
      const list = readCsv(readFileSync(file)), weeks = [...new Set(list.map((r) => r["측정 주"].replace(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/, (_, y, m, x) => `${y}-${m.padStart(2, "0")}-${x.padStart(2, "0")}`)))];
      if (weeks.length !== 1) throw new Error(`표에 측정 주가 ${weeks.length}가지예요: ${weeks.join(", ")}`);
      if (weeks[0] !== d.meta.week) console.warn(`표는 ${weeks[0]}, 지금 자료는 ${d.meta.week} 측정이에요. 새 표를 만들지 확인하세요.`);
      console.log(word(count(list), weeks[0]));
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
