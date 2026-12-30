// 사람이 채운 확인표 결과를 넣는다: node scripts/verdict.mjs 결과.txt [같이 고칠 글.md …]
// 확인표.html의 '결과를 글로 복사'로 나온 글을 그대로 저장한 파일을 읽어, 센 수만 data/verdict.json에 적고 README.md와 뒤에 적은 글의 표시 사이를 고친다.
// 첫 화면은 다시 지으면(node scripts/build.mjs) 바뀐다. 가게별 결과는 저장소에 넣지 않는다. 결과가 없으면 아무 데도 나오지 않는다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rows } from "./checklist.mjs";

export class Wrong extends Error {}
/** 결과 글 → { week, all, same, diff, missing }. 가게나 AI가 적은 시간이 지금 자료와 다르면 멈춘다. */
export function readVerdict(text, data, ids) {
  const lines = String(text).normalize("NFC").replace(/^\uFEFF/, "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean), week = /AI 답 (\d{4}-\d\d-\d\d) 측정/.exec(lines[0] ?? "")?.[1];
  if (!week) throw new Wrong("확인표에서 복사한 글이 아니에요. 첫 줄에 '영업시간 확인 …'이 있어야 해요");
  if (week !== data.meta.week) throw new Wrong(`${week} 자료의 결과예요. 지금 자료는 ${data.meta.week}라 넣지 않아요`);
  const want = new Map(rows(data, ids).map((r) => [String(r[0]), r])), out = { week, all: want.size, same: 0, diff: 0, missing: 0 }, seen = new Set();
  for (const line of lines.slice(1)) {
    const [no, name, , ai, got] = line.split(" | "); if (got === undefined) { if (/^\d+ \|/.test(line)) throw new Wrong(`줄이 잘렸어요: ${line}`); continue; }
    if (!want.has(no) || want.get(no)[1] !== name) throw new Wrong(`확인표에 없는 가게예요: ${line}`);
    if (ai !== `${want.get(no)[3]}: ${want.get(no)[4]}`) throw new Wrong(`AI가 적은 시간이 지금 자료와 달라요: ${line}`);
    if (seen.has(no)) throw new Wrong(`같은 가게가 두 번 있어요: ${name}`); seen.add(no);
    const k = /^(같다|다르다|못 찾음|아직)(?= |$)/.exec(got)?.[1]; if (!k) throw new Wrong(`못 알아본 답이에요: ${line}`);
    if (k !== "아직") out[{ 같다: "same", 다르다: "diff", "못 찾음": "missing" }[k]]++;
  }
  if (seen.size !== want.size) throw new Wrong(`${want.size}곳 가운데 ${seen.size}곳만 있어요. 글이 끝까지 복사됐는지 봐 주세요`);
  if (!(out.same + out.diff)) throw new Wrong("지도에서 시간을 찾은 곳이 아직 없어요");
  return out;
}
/** 한두 문장. 26곳이 어떤 곳인지, 다 못 봤거나 못 찾은 곳이 있으면 견준 수가 몇인지 그대로 밝힌다. formal은 README와 제출글의 말투 */
export function sentence({ all, same, diff, missing }, formal = false) {
  const n = same + diff, done = n + missing, [saw, was, eq] = formal ? ["봤습니다", "달랐습니다", "같았습니다"] : ["봤어요", "달랐어요", "같았어요"], who = `AI 둘 이상이 추천했고 시간이 적힌 카페 ${all}곳`, end = diff ? `${diff}곳이 ${was}.` : `모두 ${eq}.`;
  if (done === all && !missing) return `${who}을 사람이 카카오맵과 맞춰 보니 ${end}`;
  return `${who}${done < all ? ` 중 ${done}곳` : ""}을 사람이 카카오맵과 맞춰 ${saw}. ${missing ? `지도에서 시간을 찾은 ${n}곳${diff ? " 가운데" : "은"}` : "그중"} ${end}`;
}
export const START = "<!--확인결과-->", END = "<!--/확인결과-->";
export function put(text, line) { const i = text.indexOf(START), j = text.indexOf(END); if (i < 0 || j < i) throw new Wrong(`${START}${END} 자리가 없어요`); return text.slice(0, i + START.length) + line + text.slice(j); }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url)), [file, ...posts] = process.argv.slice(2), read = (p) => readFileSync(p, "utf8");
  try {
    if (!file || !existsSync(file)) throw new Wrong("node scripts/verdict.mjs 결과.txt [같이 고칠 글.md …]");
    const v = readVerdict(read(file), JSON.parse(read(`${root}data/genrank.json`)), JSON.parse(read(`${root}data/ids.json`))), line = sentence(v), text = sentence(v, true), targets = [`${root}README.md`, ...posts], next = targets.map((p) => put(read(p), `${text} `)); // 모두 읽힌 뒤에만 쓴다
    writeFileSync(`${root}data/verdict.json`, JSON.stringify(v) + "\n"); targets.forEach((p, i) => writeFileSync(p, next[i]));
    console.log(`${line}\n넣은 곳: data/verdict.json, ${targets.join(", ")}\n이어서: node scripts/build.mjs (첫 화면), 영상 다시 찍기(자막)`);
  } catch (e) { console.error(e instanceof Wrong ? e.message : e); process.exit(1); }
}
