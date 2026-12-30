// 공유 그림 11장(첫 화면 1, 동네 10)을 app/og/ 에 그린다. 숫자는 data/genrank.json에서 센다.
// node scripts/og.mjs answers 는 답장 그림 81장(시각 27 × 답 셋)을 app/og/a/ 에 그린다. 주마다 바뀌는 숫자가 없어서 말이나 모양을 고칠 때만 다시 그린다.
// 묶음은 쓰지 않고 이미 깔린 크롬으로 찍는다: node scripts/og.mjs (크롬 자리가 다르면 CHROME=/경로)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, mkdtempSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ANSWERS, TIMES, esc, isTold, short, silence, soloWord, timeWord } from "../app/view.mjs";

const run = promisify(execFile), root = fileURLToPath(new URL("..", import.meta.url)), out = `${root}app/og/`;
const d = JSON.parse(readFileSync(`${root}data/genrank.json`, "utf8")), q = silence(d.all);
const chrome = process.env.CHROME ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
if (!chrome) throw new Error("크롬을 못 찾았어요. CHROME=/경로 로 알려 주세요");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(`${tmpdir()}/og-`);

const html = ([a, b], line, tag) => `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css"><style>
*{box-sizing:border-box;margin:0}html,body{width:1200px;height:630px;overflow:hidden}body{position:relative;background:#2430e6;color:#fff;font-family:"Wanted Sans Variable","Wanted Sans",sans-serif;letter-spacing:-.04em;word-break:keep-all}
.brand{position:absolute;left:72px;top:56px;font-size:36px;font-weight:900}.src{position:absolute;left:72px;bottom:52px;font-size:28px;font-weight:500;letter-spacing:-.02em}
h1{position:absolute;left:68px;top:136px;font-size:112px;line-height:1.14;font-weight:900;white-space:nowrap}.line{position:absolute;left:72px;top:424px;width:640px;font-size:36px;line-height:1.36;font-weight:700}
.sign{position:absolute;right:72px;top:396px;width:356px;height:178px;border-radius:44px;background:#dcff2e;color:#1c2600;box-shadow:0 12px 0 #93b900;display:grid;place-content:center;text-align:center;rotate:-4deg}
.sign small{font-size:30px;font-weight:700;display:block}.sign b{font-size:76px;line-height:1.1;font-weight:900}.sign b.w{font-size:62px}
svg{position:absolute;right:72px;top:316px;width:356px;height:100px;rotate:-4deg;fill:none;stroke:#eef0ff;stroke-width:7;stroke-linecap:round}
</style><p class="brand">확인했어요</p><h1>${esc(a)}<br>${esc(b)}</h1><p class="line">${esc(line)}</p><svg viewBox="0 0 356 100"><path d="M64 96L178 12L292 96"/><circle cx="178" cy="12" r="11" fill="#fff" stroke="none"/></svg><div class="sign">${tag}</div><p class="src">출처: GenRank.com ${esc(short(d.meta.week))} 측정</p></html>`;

// 답장 그림: 가게 문과 팻말만. 단톡방에서는 작게 뜨므로 글자는 시각과 답 둘만 크게 적는다.
const reply = (time, k) => `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css"><style>
*{box-sizing:border-box;margin:0}html,body{width:1200px;height:630px;overflow:hidden}body{position:relative;background:#2430e6;color:#fff;font-family:"Wanted Sans Variable","Wanted Sans",sans-serif;letter-spacing:-.045em;word-break:keep-all}
.door{position:absolute;left:90px;top:34px;width:1020px;height:620px;border:22px solid #1a22c4;border-radius:90px 90px 0 0;background:#3a4af5}.o .door{background:#ffc34d}
.all{position:absolute;left:0;top:0;width:1200px;height:630px;transform-origin:600px 74px}.x .all{transform:rotate(-3deg)}.n .all{transform:rotate(4deg)}
svg{position:absolute;left:0;top:0;width:1200px;height:630px;fill:none;stroke:#eef0ff;stroke-width:14;stroke-linecap:round}.o svg{stroke:#8a4b00}
.sign{position:absolute;left:190px;top:186px;width:820px;height:340px;border-radius:76px;background:#dcff2e;color:#1c2600;box-shadow:0 22px 0 #93b900;display:grid;place-content:center;text-align:center;font-weight:900;white-space:nowrap}
.x .sign{background:#12166e;color:#fff;box-shadow:0 22px 0 #0a0d45}.n .sign{background:#f3f5ff;color:#2430e6;box-shadow:0 22px 0 #a3affa}
.sign small{font-size:96px;line-height:1.1;font-weight:800}.sign b{font-size:148px;line-height:1.12;font-weight:900}.brand{position:absolute;left:0;right:0;bottom:22px;text-align:center;font-size:34px;font-weight:900}.o .brand{color:#5b3100}
</style><body class="${k}"><div class="door"></div><div class="all"><svg viewBox="0 0 1200 630"><path d="M330 200L600 74L870 200"/><circle cx="600" cy="74" r="20" fill="#fff" stroke="none"/></svg><div class="sign"><small>${esc(timeWord(time))}</small><b>${ANSWERS[k]}</b></div></div>${k === "n" ? "" : '<p class="brand">확인했어요</p>'}</body></html>`; // "아직 몰라요" 밑에 "확인했어요"가 붙으면 말이 뒤집혀 읽혀서 뺀다

const made = { week: d.meta.week, regions: {} }, onlyAnswers = process.argv.includes("answers");
const jobs = onlyAnswers ? TIMES.flatMap((t) => Object.keys(ANSWERS).map((k) => [`a/${t.replace(":", "")}-${k}`, reply(t, k)])) : [["og", html(["AI가 추천한 카페,", "그 시간에 열어요?"], soloWord(q), '<b class="w">7시에<br>영업?</b>')]];
if (!onlyAnswers) for (const r of d.all) {
  const n = r.shops.filter(isTold).length;
  made.regions[r.slug] = `${n}/${r.shops.length}`;
  jobs.push([r.slug, html([`${r.name} 카페,`, "그 시간에 열어요?"], "지도에서 확인하고 단톡방에 답장하세요.", `<small>시간이 적힌 곳</small><b>${made.regions[r.slug]}</b>`)]);
}
mkdirSync(`${out}a`, { recursive: true }); mkdirSync(`${tmp}/a`);
// 크롬을 한꺼번에 81개 띄우지 않고 여섯씩 돌린다
const line = jobs.map((x, i) => [...x, i]);
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = line.shift()); ) await draw(job); }));
async function draw([name, page, i]) {
  writeFileSync(`${tmp}/${name}.html`, page);
  await run(chrome, ["--headless=new", `--user-data-dir=${tmp}/u${i}`, "--no-first-run", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${out}${name}.png`, pathToFileURL(`${tmp}/${name}.html`).href], { timeout: 50000 });
  if (statSync(`${out}${name}.png`).size < 5000) throw new Error(`${name}.png이 비었어요`);
}
if (!onlyAnswers) writeFileSync(`${out}made.json`, JSON.stringify(made, null, 1) + "\n");
rmSync(tmp, { recursive: true, force: true });
console.log(`공유 그림 ${jobs.length}장 · ${onlyAnswers ? "답장" : made.week}`);
