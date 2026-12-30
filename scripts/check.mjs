// 배포 전 점검: SITE_URL=https://주소/ node scripts/check.mjs   지은 site/ 를 읽어 본다. 하나라도 틀리면 1로 끝난다.
// 공유 그림이 배포 주소로 시작하고 파일이 있는지, 대표 주소, 사이트맵, robots.txt, 404.html, 출처 표시, 키가 안 들어갔는지.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("../site/", import.meta.url)), url = process.env.SITE_URL ?? "", bad = [], ok = [];
const say = (name, wrong) => (wrong.length ? bad.push(`${name}: ${wrong.length}건. 예) ${wrong[0]}`) : ok.push(name));
if (!/^https:\/\/[^/]+\/(.*\/)?$/.test(url)) { console.error("SITE_URL을 https://로 시작하고 /로 끝나게 넣어 주세요"); process.exit(1); }
if (!existsSync(`${site}index.html`)) { console.error("site/가 없어요. 먼저 node scripts/build.mjs"); process.exit(1); }
const files = readdirSync(site, { recursive: true }).map((f) => String(f).normalize("NFC")), pages = files.filter((f) => f.endsWith(".html")), html = new Map(pages.map((f) => [f, readFileSync(site + f, "utf8")]));
const meta = (h, p) => h.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))?.[1] ?? "", un = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'");
say("공유 그림이 배포 주소로 시작", pages.filter((f) => !meta(html.get(f), "og:image").startsWith(url)));
say("공유 그림 파일이 있음", pages.filter((f) => !existsSync(site + meta(html.get(f), "og:image").slice(url.length))));
say("대표 주소가 제 주소", pages.filter((f) => f !== "404.html" && un(html.get(f).match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? "") !== url + f.replace(/index\.html$/, "")));
const map = existsSync(`${site}sitemap.xml`) ? [...readFileSync(`${site}sitemap.xml`, "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => decodeURI(un(m[1]))) : [];
const listed = pages.filter((f) => !html.get(f).includes('content="noindex"')).map((f) => url + f.replace(/index\.html$/, ""));
say("사이트맵에 검색할 쪽이 모두 있음", map.length ? listed.filter((x) => !map.includes(x)) : ["sitemap.xml이 없어요"]);
say("사이트맵의 주소가 모두 열림", map.filter((x) => !listed.includes(x)));
say("robots.txt가 사이트맵을 가리킴", readFileSync(`${site}robots.txt`, "utf8").includes(`Sitemap: ${url}sitemap.xml`) ? [] : ["robots.txt"]);
say("404.html이 있고 첫 화면으로 이어짐", html.get("404.html")?.includes(`href="${new URL(url).pathname}"`) ? [] : ["404.html"]);
say("모든 쪽에 출처 표시", pages.filter((f) => !/출처: <a[^>]*>GenRank\.com/.test(html.get(f))));
say("API 키가 없음", files.filter((f) => /\.(html|mjs|json|css|txt|xml)$/.test(f) && /grk_[A-Za-z0-9]{6,}/.test(readFileSync(site + f, "utf8"))));
for (const x of ok) console.log(`통과  ${x}`);
for (const x of bad) console.error(`틀림  ${x}`);
console.log(`쪽 ${pages.length}, 사이트맵 ${map.length}`); if (bad.length) process.exit(1);
