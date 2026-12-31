// data/genrank.json -> site/ : 첫 화면, 동네마다 한 쪽, 가게마다 한 쪽. 설치할 것 없음: node scripts/build.mjs
// SITE_URL=https://… (끝에 /) 을 주면 대표 주소와 사이트맵까지 만든다.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkIds } from "./ids.mjs";
import { sentence } from "./verdict.mjs";
import { street, streetOf, ANSWERS, doorFoot, doorHead, doorScript, signHeard, about, area, areas, front, demoShop, TIMES, big, choices, pick, sharePath, timeWord, yesWord, here, hydrate, esc, short, questionUrl, sourceUrl, hoursText, silence, isTold, totals, why, grid, steps, foot, permits, sign, GR } from "../app/view.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), at = (p) => root + p;
const url = process.env.SITE_URL ?? "", base = url ? new URL(url).pathname : "/";
if (url && !url.endsWith("/")) throw new Error("SITE_URL은 /로 끝나야 해요");
const d = JSON.parse(readFileSync(at("data/genrank.json"), "utf8")), frame = readFileSync(at("app/body.html"), "utf8");
// 화면의 숫자는 모두 여기서 자료를 다시 세어 넣는다. 새 주 자료로 바뀌면 문구의 숫자도 따라 바뀐다.
const heard = silence(d.all), permit = permits(d.all), total = totals(d.signal);
delete d.meta.one;
// 답장 주소에 적을 가게 번호. 새 가게의 번호는 scripts/fetch.mjs가 더한다.
const ids = JSON.parse(readFileSync(at("data/ids.json"), "utf8")), no = new Map(ids.shops.map(([n, id]) => [id, n]));
checkIds(ids);
for (const r of d.regions) { r.no = ids.regions.find((x) => x[1] === r.slug)?.[0]; if (r.no === undefined) throw new Error(`번호가 없는 동네예요: ${r.slug}`); }
for (const s of d.all.flatMap((r) => r.shops)) { if (!no.has(s.id)) throw new Error(`번호가 없는 가게예요: ${s.id}. data/ids.json을 보세요`); s.no = no.get(s.id); }
const thursday = (week) => { const [y, m, dd] = week.split("-").map(Number); return new Date(Date.UTC(y, m - 1, dd + 4)).toISOString().slice(0, 10); }; // 측정 주는 일요일에 시작한다
// 사람이 확인표로 맞춰 본 결과. 있고, 지금 자료의 것일 때만 첫 화면에 적는다. 없으면 자리도 안 보인다.
const matched = existsSync(at("data/verdict.json")) ? JSON.parse(readFileSync(at("data/verdict.json"), "utf8")) : null;
if (matched?.week === d.meta.week) d.meta.verdict = { same: matched.same, diff: matched.diff }; else if (matched) console.warn(`확인표 결과가 ${matched.week} 자료의 것이라 화면에 안 넣었어요.`);
// 달랐던 가게의 이름과 시간. 수가 결과와 다르거나 자료에 없는 가게면 멈춘다.
const diffs = d.meta.verdict && existsSync(at("data/differed.json")) ? JSON.parse(readFileSync(at("data/differed.json"), "utf8")) : null;
if (diffs) {
  if (diffs.week !== d.meta.week || diffs.shops.length !== matched.diff) throw new Error("data/differed.json이 확인표 결과와 달라요");
  diffs.shops = diffs.shops.map((x) => { const s = d.all.flatMap((r) => r.shops).find((y) => y.id === x.id); if (!s) throw new Error(`자료에 없는 가게예요: ${x.id}`); return { ...x, name: s.name, src: sourceUrl(s, d.all.find((r) => r.shops.includes(s)).slug), url: `${base}s/${encodeURIComponent(s.id)}/` }; });
}
// 동네 불빛에 세울 가게. 첫 화면에만 싣는다. 글은 측정한 주의 목요일 저녁 7시로 지어 두고, 화면이 켜지면 오늘 날짜로 다시 그린다.
const lamps = streetOf(d.all.map((r) => hydrate(r)), d.meta.week);
const fillIn = { street: street(lamps, { date: thursday(d.meta.week), time: "19:00" }, d.meta, d.meta.verdict), src: `출처: <a href="${GR}">GenRank.com</a> ${short(d.meta.week)} 측정`, why: why(d.signal, total, "", `<a href="${base}#data">동네별 자료와 답장이 만들어지는 순서 보기</a>`, heard, d.meta.verdict && sentence(matched), diffs), sign: sign(), steps: steps(permit), grid: grid(d.signal, total), foot: foot(d.meta, permit) };
const body = frame.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in fillIn)) throw new Error(`틀에 모르는 칸 ${k}`); return fillIn[k]; });
// 공유 그림은 scripts/og.mjs가 그린다. 그림에 적힌 숫자가 지금 자료와 다르면 동네 숫자 대신 측정 주가 적힌 첫 그림을 단다.
// 처음 여는 동네. 막대를 밀 때 팻말이 많이 바뀌는 제주로 둔다. 자료에 없으면 첫 동네를 쓴다.
const HOME = "jeju", home = d.all.find((r) => r.slug === HOME) ?? d.all[0];
// 시연용 가상 가게는 화면에만 넘기고 위의 숫자와 가게 목록에는 넣지 않는다.
const demo = JSON.parse(readFileSync(at("data/demo.json"), "utf8"));
const drawn = existsSync(at("app/og/made.json")) ? JSON.parse(readFileSync(at("app/og/made.json"), "utf8")) : { week: "", regions: {} };
const fits = (r) => drawn.week === d.meta.week && drawn.regions[r.slug] === `${r.shops.filter(isTold).length}/${r.shops.length}`;
const stale = d.all.filter((r) => !fits(r));
if (stale.length) console.warn(`공유 그림이 옛 자료예요: ${stale.map((r) => r.name).join(", ")}. node scripts/og.mjs 로 다시 그려 주세요.`);
rmSync(at("site"), { recursive: true, force: true });
const put = (p, s) => { const f = at(`site/${p}`); mkdirSync(f.slice(0, f.lastIndexOf("/")), { recursive: true }); writeFileSync(f, s); };
for (const f of ["style.css", "main.mjs", "view.mjs", "knock.mjs"]) { mkdirSync(at("site"), { recursive: true }); cpSync(at(`app/${f}`), at(`site/${f}`)); }

const between = (s, a, b, inner) => { const i = s.indexOf(a); if (i < 0) throw new Error(`틀에 ${a}가 없어요`); const j = s.indexOf(b, i + a.length); if (j < 0) throw new Error(`틀에 ${b}가 없어요`); return s.slice(0, i + a.length) + inner + s.slice(j); };
const cut = (s, name) => { const a = `<!--${name}-->`, b = `<!--/${name}-->`; if (!s.includes(a) || !s.includes(b)) throw new Error(`틀에 ${name} 표시가 없어요`); return s.slice(0, s.indexOf(a)) + s.slice(s.indexOf(b) + b.length); };
const json = (o) => JSON.stringify(o).replace(/</g, "\\u003c");
const when = { kind: "cafe", date: d.meta.week, time: "19:00", n: 0 };
const paths = [];

function page(path, region, { title, desc, shop, more = "", ld, hidden = false, og = fits(region) ? `${region.slug}.png` : "og.png", alt = `${region.name} 카페에서 시간이 적힌 곳` }) {
  const r = hydrate(region), o = { ...when, region: region.slug }, choice = choices(r.shops, o);
  const real = shop && !shop.demo;
  let s = between(body, 'id="slip">', '</div><p class="src">', real ? front(shop, region, d.meta) : pick(o, d.regions, choice, { query: "", hits: null, all: true, mine: new Map(), base, verdict: d.meta.verdict, week: d.meta.week }));
  if (real) s = s.replace("stage s-pick", "stage s-wait");
  s = between(s, 'id="more">', "</div>", more);
  // 근거 설명과 자료 표는 첫 화면에만 둔다. 동네·가게 쪽은 제 이야기만 하고 첫 화면으로 잇는다.
  s = path === "" ? between(s, '<p id="here">', "</p>", here(d.signal, region.slug)) : cut(cut(cut(s, "why"), "data"), "street");
  const boot = { preview: false, base, meta: d.meta, signal: d.signal, regions: d.regions, region, demo, ...(path === "" ? { street: lamps } : {}), ...(shop ? { shop: shop.id } : {}) };
  shell(path, s, boot, { title, desc, og, alt, head: (hidden ? '<meta name="robots" content="noindex">' : "") + (ld ? `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@graph": ld })}</script>` : "") });
  if (!hidden) paths.push(path);
}
function shell(path, s, boot, { title, desc, og, alt, head = "", file = `${path}index.html`, self = true }) {
  const link = url && self ? `<link rel="canonical" href="${esc(url + path)}"><meta property="og:url" content="${esc(url + path)}">` : "";
  const card = `<meta property="og:image" content="${esc(url || base)}og/${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(alt)}"><meta name="twitter:card" content="summary_large_image">`;
  put(file, `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232430e6'/%3E%3Cpath d='M7 13L16 4L25 13' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linejoin='round'/%3E%3Crect x='3' y='11' width='26' height='17' rx='5' fill='%23dcff2e'/%3E%3Cpath d='M10 19.5l4.4 4.2L22.5 15.5' fill='none' stroke='%2312166e' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:locale" content="ko_KR">${link}${card}${head}
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wanted-sans@1.0.3/fonts/webfonts/variable/split/WantedSansVariable.css"><link rel="stylesheet" href="${base}style.css"></head><body>${s}
${boot ? `<script type="application/json" id="boot">${json(boot)}</script><script type="module" src="${base}main.mjs"></script>` : ""}</body></html>
`);
}
// 답장 쪽: 시각 27개 × 답 셋. 가게와 날짜는 # 뒤에 있어서 서버도 단톡방도 모른다. 그래서 그림과 제목에는 시각과 답만 적는다.
// 받은 사람만 여는 쪽이라 검색과 사이트맵에서는 뺀다.
let answers = 0;
function answerPage(time, k) {
  const word = ANSWERS[k], cls = { o: "s-yes", x: "s-no s-x", n: "s-no" }[k], yes = yesWord(time), first = home;
  let s = between(body, 'id="slip">', '</div><p class="src">', `${big([`${timeWord(time)},`, `${word}.`])}<div class="do"><p class="hint">단톡방에 붙는 답장 팻말이에요. 가게 이름과 날짜는 함께 온 글에 있어요.</p><a class="b go" href="${base}#t=${time}">나도 카페 확인하기</a></div>`).replace(/(<span id="when">)[^<]*/, `$1${timeWord(time)}`);
  s = cut(cut(cut(s, "why"), "data"), "street").replace("stage s-pick", `stage ${cls}`).replace('<span id="yes">영업 중</span>', `<span id="yes" style="font-size:${yes.size}">${yes.text}</span>`).replace('id="z">다음에', 'id="z">안 열어요');
  // 보이는 글은 그대로 두고, 커튼을 치는 스크립트만 무대 바로 뒤에 붙인다. 자바스크립트가 꺼져 있으면 처음부터 답이 보인다.
  s = s.replace('<section class="sec pale more">', () => `<script>${doorScript(json(doorHead([`${timeWord(time)},`, "열까요?"], signHeard(time, k))), json(doorFoot()))}</script>$&`.replace("$&", () => '<section class="sec pale more">'));
  const png = `a/${time.replace(":", "")}-${k}.png`;
  if (!existsSync(at(`app/og/${png}`))) throw new Error(`답장 그림이 없어요: ${png}. node scripts/og.mjs answers 로 그려 주세요`);
  shell(sharePath(time, k), s, { preview: false, base, meta: d.meta, signal: d.signal, regions: d.regions, region: first, demo, share: { time, k } }, { title: `${timeWord(time)}, ${word}`, desc: k === "n" ? "찾아봤지만 아직 확인이 안 됐어요. 눌러서 무엇을 모르는지 보세요." : "언제 무엇으로 확인했는지, 아직 모르는 것은 무엇인지 눌러서 보세요.", og: png, alt: `가게 문에 걸린 팻말: ${timeWord(time)}, ${word}`, head: '<meta name="robots" content="noindex">' });
  answers++;
}
for (const time of TIMES) for (const k of Object.keys(ANSWERS)) answerPage(time, k);

// 검색엔진이 읽는 자료(JSON-LD). 자료에 근거가 있는 칸만 넣는다. AI가 적은 영업시간은 확인된 사실이 아니라서 openingHours로 넣지 않고,
// 자리는 이름과 동네가 인허가 자료와 맞은 가게만 넣는다.
const abs = (p) => (url || base) + encodeURI(p), site = { "@type": "WebSite", "@id": `${abs("")}#site`, name: "확인했어요", url: abs(""), inLanguage: "ko" };
const trail = (...steps) => ({ "@type": "BreadcrumbList", itemListElement: steps.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: abs(p) })) });
const webpage = (p, name, description, source, more = {}) => ({ "@type": "WebPage", "@id": abs(p), url: abs(p), name, description, inLanguage: "ko", isPartOf: { "@id": site["@id"] }, isBasedOn: source, ...more });
const shopLd = (s, region, title, desc) => [webpage(`s/${s.id}/`, title, desc, [sourceUrl(s, region.slug), questionUrl(d.signal.leaf, region.slug)], { about: { "@type": "CafeOrCoffeeShop", name: s.name, ...(s.permit?.status === "open" && s.lat != null ? { geo: { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng } } : {}) } }), site, trail(["확인했어요", ""], [`${region.name} 카페`, `r/${region.slug}/`], [s.name, `s/${s.id}/`])];

const names = [], seen = new Set(), nav = areas(base, d.regions);
for (const region of d.all) {
  const shops = hydrate(region).shops, told = shops.filter(isTold).length, wk = short(d.meta.week);
  put(`data/${region.slug}.json`, json(region));
  const head = { title: `${region.name} 카페, 오늘 몇 시까지 열어요? | 확인했어요`, desc: `AI가 ${region.name} 카페로 부른 ${shops.length}곳 가운데 여닫는 시간이 적힌 곳은 ${told}곳이에요. 약속 시간에 여는지 확인하고 단톡방에 답장하세요. ${wk} 측정, 출처: GenRank.com` };
  if (region === home) page("", region, { title: "AI가 추천한 카페, 그 시간에 열어요? | 확인했어요", desc: "AI가 추천한 카페가 약속 시간에 여는지 지도에서 확인하고, 단톡방에 보낼 답장을 만드는 서비스예요. 출처: GenRank.com", more: nav, ld: [site], og: "og.png", alt: "AI가 추천한 카페, 그 시간에 열어요?" });
  page(`r/${region.slug}/`, region, { ...head, more: area(region, d.meta, d.signal, base, d.regions), ld: [webpage(`r/${region.slug}/`, head.title, head.desc, questionUrl(d.signal.leaf, region.slug)), site, trail(["확인했어요", ""], [`${region.name} 카페`, `r/${region.slug}/`])] });
  for (const s of shops) {
    names.push({ id: s.id, name: s.name, st: s.permit?.status, said: s.said, ais: s.ais, k: "cafe", region: region.slug, regionName: region.name });
    if (seen.has(s.id)) throw new Error(`같은 가게가 두 번: ${s.id}`); seen.add(s.id);
    const h = s.said.map((x) => `${d.signal.ais[x.by]} 답에는 ${hoursText(x)}`).join(", ");
    // 제목은 자료에 있는 만큼만 말한다. 시간이 없는 가게에 "몇 시까지 해요?"라고 적지 않는다.
    const title = `${isTold(s) ? `${s.name} 몇 시까지 해요?` : s.said.length ? `${s.name}, AI가 적은 시간은 일부뿐이에요` : `${s.name}, AI 답에 영업시간이 없어요`} ${region.name} 카페 | 확인했어요`, desc = `${region.name} ${s.name}: ${s.ais.length > 1 ? `AI ${s.ais.length}곳이` : `AI 한 곳(${d.signal.ais[s.ais[0]]})이`} 추천했고, ${h ? `${h}라고 적혀 있어요` : "여닫는 시간은 안 적었어요"}. 네 주 동안 AI 답 ${s.trials}개 중 ${s.mentions}개에 나왔어요. 가기 전에 확인하세요. ${wk} 측정, 출처: GenRank.com`;
    page(`s/${s.id}/`, region, { shop: s, title, desc, more: about(s, region, d.meta, d.signal, base), ld: shopLd(s, region, title, desc) });
  }
}
page("demo/", home, { hidden: true, shop: demoShop(demo), title: "예시 가게로 답장 만들어 보기 | 확인했어요", desc: "지어낸 가게로 지도 확인부터 단톡방 답장까지 눌러 보는 쪽이에요.", og: "og.png", alt: "AI가 추천한 카페, 그 시간에 열어요?" });
// 없는 주소로 온 사람에게 보이는 쪽. 어느 깊이에서 열려도 되도록 주소를 모두 처음부터 적는다.
let lost = between(body, 'id="slip">', '</div><p class="src">', `${big(["없는", "주소예요."])}<div class="do"><p class="hint">주소가 바뀌었거나, 이번 주 자료에서 빠진 가게일 수 있어요.</p><a class="b go" href="${base}">첫 화면으로 가기</a></div>`).replace("stage s-pick", "stage s-no");
lost = between(cut(cut(cut(lost, "why"), "data"), "street"), 'id="more">', "</div>", nav);
shell("", lost, null, { title: "없는 주소예요 | 확인했어요", desc: "주소가 바뀌었거나 이번 주 자료에서 빠진 가게예요.", og: "og.png", alt: "AI가 추천한 카페, 그 시간에 열어요?", head: '<meta name="robots" content="noindex">', file: "404.html", self: false });
cpSync(at("app/og/a"), at("site/og/a"), { recursive: true });
for (const f of ["og.png", ...d.all.filter(fits).map((r) => `${r.slug}.png`)]) cpSync(at(`app/og/${f}`), at(`site/og/${f}`));
put("data/names.json", json(names));
put("data/ids.json", json(ids));
put("robots.txt", `User-agent: *\nAllow: /\n${url ? `Sitemap: ${url}sitemap.xml\n` : ""}`);
if (url) put("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${esc(encodeURI(url + p))}</loc></url>`).join("")}</urlset>\n`);
console.log(`쪽 ${paths.length} · 답장 쪽 ${answers} · 예시 쪽 1 · 가게 ${names.length} · 동네 ${d.all.length} · 주소 ${url || "(미정)"}`);
if (!url) console.warn(`
!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  SITE_URL 없이 지었어요. 이대로 배포하지 마세요.
  팻말 그림이 단톡방에 안 뜨고, 사이트맵과 대표 주소가 없어요.
  배포용:  SITE_URL=https://주소/ node scripts/build.mjs
  점검:    SITE_URL=https://주소/ node scripts/check.mjs
!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
`);
