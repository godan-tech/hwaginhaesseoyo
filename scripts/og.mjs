// 공유 그림 11장(첫 화면 1, 동네 10)을 app/og/ 에 그린다. 숫자는 data/genrank.json에서 센다.
// node scripts/og.mjs answers 는 답장 그림 81장(시각 27 × 답 셋)을 app/og/a/ 에 그린다. 주마다 바뀌는 숫자가 없어서 말이나 모양을 고칠 때만 다시 그린다.
// 묶음은 쓰지 않고 이미 깔린 크롬으로 찍는다: node scripts/og.mjs (크롬 자리가 다르면 CHROME=/경로)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, mkdtempSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ANSWERS, TIMES, emOf, esc, front3, isTold, short, silence, soloWord, timeSize, timeWord } from "../app/view.mjs";

const run = promisify(execFile), root = fileURLToPath(new URL("..", import.meta.url)), out = `${root}app/og/`;
const d = JSON.parse(readFileSync(`${root}data/genrank.json`, "utf8")), q = silence(d.all);
const chrome = process.env.CHROME ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
if (!chrome) throw new Error("크롬을 못 찾았어요. CHROME=/경로 로 알려 주세요");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(`${tmpdir()}/og-`);

// 문과 팻말은 화면에 쓰는 조각과 style.css를 그대로 불러 그린다. 그래서 화면을 고치면 그림도 같은 모양이 된다.
const page = (css, body) => `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css"><link rel="stylesheet" href="${pathToFileURL(`${root}app/style.css`).href}"><style>
html,body{width:1200px;height:630px;overflow:hidden}body{position:relative;background:#2430e6;color:#fff}.board{position:absolute;margin:0;border:0;min-height:0;max-height:none;clip-path:none}.door .bar{display:none!important}
${css}</style>${body}</html>`;
const html = ([a, b], line, [cls, front, back]) => page(`.brand{position:absolute;left:32px;top:0;zoom:2.1}.src{position:absolute;left:72px;bottom:48px;padding:0;font-size:28px}
h1{position:absolute;left:68px;top:142px;font-size:84px;line-height:1.18;font-weight:900;letter-spacing:-.045em;white-space:nowrap}.line{position:absolute;left:72px;top:378px;width:600px;font-size:36px;line-height:1.36;font-weight:700;letter-spacing:-.03em}
.board{left:724px;top:112px;width:540px;height:518px}.board>*{--u:1.42px!important}.door{width:540px!important}`, `<p class="brand">확인했어요</p><h1>${esc(a)}<br>${esc(b)}</h1><p class="line">${esc(line)}</p><div class="${cls}"><div class="board">${front3(front, back)}</div></div><p class="src">출처: GenRank.com ${esc(short(d.meta.week))} 측정</p>`);
const two = (a, b, size = "") => `<span class="two2"><span style="font-size:${a.length > 8 ? ".74em" : timeSize(a)}">${esc(a)}</span><strong${size && ` style="font-size:${size}"`}>${esc(b)}</strong></span>`;

// 답장 그림: 가게 유리문이 그림을 채우고 팻말만 크게 건다. 단톡방에서는 작게 뜨므로 글자는 시각과 답 둘만 적는다.
const reply = (time, k) => { const face = two(timeWord(time), ANSWERS[k], `${Math.min(1.72, 5.1 / emOf(ANSWERS[k])).toFixed(2)}em`); return page(`.board{inset:0;width:1200px;height:630px}.board>*{--u:2.62px!important}.door{top:0;width:1200px!important;border:0;border-radius:0;box-shadow:none}.hang{top:calc(var(--u)*-9)}.sd{top:calc(var(--u)*80)}.tag b{box-shadow:inset 0 calc(var(--u)*3) 0 #fff9,inset 0 calc(var(--u)*-5) 0 #6d8c0040!important}.s-no .tag b{box-shadow:inset 0 calc(var(--u)*-5) 0 #5a68e040!important}.tag b::after{background:#ffffff59}.s-no .tag b::after{opacity:.5}.s-x .tag b::after{opacity:.2!important}
.s-no .tag{transform:rotateZ(5deg) rotateY(-10deg)}.s-no .sd{transform:rotate(5deg)}.brand2{position:absolute;left:44px;bottom:4px;font-size:26px;line-height:1.1;font-weight:900;letter-spacing:-.03em}.s-yes .brand2{color:#5b3100}`,
  `<div class="${{ o: "s-yes", x: "s-no s-x", n: "s-no" }[k]}"><div class="board">${front3(k === "o" ? "" : face, k === "o" ? face : "")}</div>${k === "n" ? "" : '<p class="brand2">확인했어요</p>'}</div>`); }; // "아직 몰라요" 밑에 "확인했어요"가 붙으면 말이 뒤집혀 읽혀서 뺀다

const made = { week: d.meta.week, regions: {} }, onlyAnswers = process.argv.includes("answers");
const jobs = onlyAnswers ? TIMES.flatMap((t) => Object.keys(ANSWERS).map((k) => [`a/${t.replace(":", "")}-${k}`, reply(t, k)])) : [["og", html(["AI가 추천한 카페,", "그 시간에 열어요?"], soloWord(q), ["s-yes", "", two(timeWord("19:00"), ANSWERS.o)])]];
if (!onlyAnswers) for (const r of d.all) {
  const n = r.shops.filter(isTold).length;
  made.regions[r.slug] = `${n}/${r.shops.length}`;
  jobs.push([r.slug, html([`${r.name} 카페,`, "그 시간에 열어요?"], "지도에서 확인하고 단톡방에 답장하세요.", ["s-wait", two("시간이 적힌 곳", made.regions[r.slug], "2em"), ""])]);
}
mkdirSync(`${out}a`, { recursive: true }); mkdirSync(`${tmp}/a`);
// 크롬을 한꺼번에 81개 띄우지 않고 여섯씩 돌린다
const line = jobs.map((x, i) => [...x, i]);
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = line.shift()); ) await draw(job); }));
async function draw([name, text, i]) {
  writeFileSync(`${tmp}/${name}.html`, text);
  await run(chrome, ["--headless=new", `--user-data-dir=${tmp}/u${i}`, "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${out}${name}.png`, pathToFileURL(`${tmp}/${name}.html`).href], { timeout: 50000 });
  if (statSync(`${out}${name}.png`).size < 5000) throw new Error(`${name}.png이 비었어요`);
}
if (!onlyAnswers) writeFileSync(`${out}made.json`, JSON.stringify(made, null, 1) + "\n");
rmSync(tmp, { recursive: true, force: true });
console.log(`공유 그림 ${jobs.length}장 · ${onlyAnswers ? "답장" : made.week}`);
