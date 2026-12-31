import { canHear, ear as earOf } from "./knock.mjs";
import { EAR, streetRows, lights, litWord, lit, winWord, winNote, hiDoor, isOld, sameDate, seenAt, seenOf, DOORS, RAPS, atWord, doorFoot, doorHead, rapWord, recall, signHeard, signLine, hoursText, about, altPool, area, DEMO, DEMO2, demoSpares, extra, KINDS, demoShop, labelOf, meetWord, SIZES, TIMES, TYPED, answer, ask, at, big, board, choices, count, dayWord, found, hang, here, hourWord, hung, hydrate, ics, keyOf, message, mineOwn, notice, offWord, own, pack, parseDate, partOf, pick, planWord, placeOf, says, seal, search, share, slip, mapName, start, tag, timeWord, tone, unpack, unseal, unshare, way, whereWord, yesWord, ymd } from "./view.mjs";

const $ = (id) => document.getElementById(id);
const boot = JSON.parse($("boot").textContent);
// 새 주를 두 주째 못 받았으면 "이번 주에 새로 나온"이라고 말하지 않는다
const fill = (r) => { const x = hydrate(r); if (Date.now() - parseDate(boot.meta.week) > 13 * 864e5) for (const s of x.shops) s.fresh = false; return x; };
const cache = { [boot.region.slug]: fill(boot.region) };
const today = () => ymd(new Date());
const clock = () => new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
// 저녁 7시가 이미 지났으면 다음 반 시간으로, 밤 10시도 지났으면 내일 저녁 7시로 시작한다
function first() {
  const d = new Date(), m = Math.ceil((d.getHours() * 60 + d.getMinutes() + 15) / 30) * 30;
  if (m <= 1140) return { date: today(), time: "19:00" };
  if (m <= 1320) return { date: today(), time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` };
  return { date: ymd(new Date(Date.now() + 864e5)), time: "19:00" };
}
const demo = { ...demoShop(boot.demo), alts: demoSpares(boot.demo) };
const state = { region: boot.region.slug, kind: "cafe", ...first(), n: 0, shop: boot.shop ?? null };
let got = null, gotAlt = null, past = false, memo = null, choice = null, region = cache[state.region], query = "", hits = null, all = false, known = null, shared = null, turn = 0, stuckLoad = []; // known: 짧은 답장 주소의 번호로 찾은 가게, shared: 받은 답장의 주소
const homeDoc = !!document.querySelector(".why"), homeTitle = document.title, homeMore = $("more").innerHTML, signFirst = boot.share && [($("stage").dataset.first ?? $("stage").className).replace("stage ", ""), $("slip").innerHTML.replace("</p>", `</p><p class="hint${boot.share.k === "n" ? " nobody" : ""}">${signLine(boot.share.k)}</p>`)]; // 첫 화면으로 연 문서인지

function readHash() {
  const q = new URLSearchParams(location.hash.slice(1)), path = location.pathname.slice(boot.base.length), seg = /^s\/([^/]+)\/$/.exec(path)?.[1], shop = seg && decodeURIComponent(seg), slug = /^r\/([^/]+)\/$/.exec(path)?.[1];
  if (boot.regions.some((r) => r.slug === slug)) state.region = slug;
  state.shop = path === "demo/" ? (q.get("s")?.startsWith(DEMO2) ? q.get("s") : DEMO) : shop ?? null;
  if (boot.regions.some((r) => r.slug === q.get("r"))) state.region = q.get("r");
  if (["cafe", "meal"].includes(q.get("k")) && boot.regions.some((r) => r.meal)) state.kind = q.get("k");
  if (/^\d{4}-\d\d-\d\d$/.test(q.get("d") ?? "") && (q.get("d") >= today() || q.get("c")) && !isNaN(parseDate(q.get("d")))) state.date = q.get("d");
  if (TIMES.includes(q.get("t"))) state.time = q.get("t");
  if (SIZES.includes(+q.get("n"))) state.n = +q.get("n");
  if (q.get("s") && path !== "demo/" && (!q.get("r") || state.region === q.get("r"))) state.shop = q.get("s");
  got = q.get("c"); past = state.date < today();
}
const linkOf = (x, c) => (boot.preview ? "" : `${location.origin}${boot.base}${c && !x.id.startsWith(TYPED) ? `s/${encodeURIComponent(x.id)}/` : ""}#${new URLSearchParams({ r: x.region, k: x.kind, d: x.date, t: x.time, ...(x.n ? { n: x.n } : {}), s: x.id, ...(c ? { c } : {}) })}`);
// 단톡방에 붙이는 주소. 동네 목록에 있는 가게는 번호로, 직접 친 이름은 이름째 적는다.
function answerLink() {
  if (boot.preview) return "";
  const s = memo.now, no = s.no ?? (known?.id === s.id ? known.no : undefined);
  const { alt } = more(), altNo = alt && (alt.shop.demo ? alt.shop.code : alt.shop.no);
  return `${location.origin}${boot.base}${share({ demo: s.demo, code: s.code, ...(altNo ?? null) !== null ? { alt: altNo } : {}, no, name: s.name, region: boot.regions.find((r) => r.slug === state.region).no, date: state.date, time: state.time, n: state.n }, seal(memo, today()))}`;
}
const more = () => extra(memo, state, altPool(memo, choice), boot.meta.week);
const here1 = () => ({ id: memo.now.id, name: labelOf(memo.now), region: state.region, kind: state.kind, date: state.date, time: state.time, n: state.n });

// 저장이 막힌 브라우저(시크릿 창 설정 등)인지 먼저 써 보고, 막혔으면 화면에 그렇게 적는다
const keeps = (() => { try { localStorage.setItem("checked-try", "1"); localStorage.removeItem("checked-try"); return true; } catch { return false; } })();
const KEY = "checked-v2";
let mine = [];
try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) mine = v.filter((x) => x?.id && x.name && /^\d{4}-\d\d-\d\d$/.test(x.date) && /^\d\d:\d\d$/.test(x.time)); } catch { /* 저장이 막힌 브라우저에서는 이 화면에서만 기억한다 */ }
function setMine(v) { mine = v; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* 위와 같다 */ } showMine(); }
const showMine = () => { $("mine").innerHTML = hung(board(mine, today(), new Date()), { cal: !boot.preview, keeps, regions: boot.regions }); };
const find = (k) => mine.find((x) => keyOf(x) === k);
// 약속은 '걸어 두기'를 누른 것만 저장한다. 이미 걸어 둔 약속이면 확인한 내용을 고쳐 적는다.
const keep = () => find(keyOf(here1())) && setMine(hang(mine, { ...here1(), checked: { on: today(), at: memo.at, by: memo.by, last: memo.last } }));

let ids = null;
const getIds = async () => (ids ??= await getJson("data/ids.json"));
const getRegion = async (slug) => (cache[slug] ??= fill(await getJson(`data/${slug}.json`)));
async function getJson(path) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`${boot.base}${path}`, { signal: ctl.signal });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

// 지도 앱에 다녀오면 브라우저가 화면을 새로 띄우기도 한다. 적던 메모를 남겨 두고 같은 질문에서 잇는다.
const NOW = "checked-now";
let saved = null;
try { const v = JSON.parse(localStorage.getItem(NOW)), o = v?.state; if (v.on === today() && v.name && v.memo?.now && o.shop && boot.regions.some((r) => r.slug === o.region) && TIMES.includes(o.time) && (!o.n || SIZES.includes(o.n)) && o.kind === "cafe" && /^\d{4}-\d\d-\d\d$/.test(o.date) && o.date >= today()) saved = v; } catch { /* 저장이 막혀 있으면 이어 쓰기만 안 된다 */ }
// 목록으로 돌아가도 지우지 않는다. 첫 화면의 '이어서 보기'로 다시 연다.
function hold() {
  if (!memo || memo.end || memo.got || memo.now.demo || !(memo.asked || memo.stuck || memo.shut || memo.open || memo.log.length)) return;
  saved = { ...pack(memo, state, today()), name: labelOf(memo.now) };
  try { localStorage.setItem(NOW, JSON.stringify(saved)); } catch { /* 위와 같다 */ }
}
const forget = () => { saved = null; try { localStorage.removeItem(NOW); } catch { /* 위와 같다 */ } };
const back = () => saved && { name: saved.name, when: planWord(saved.state, today()), done: saved.memo.open || saved.memo.shut || saved.memo.stuck };

// 화면마다 주소와 방문 기록을 하나씩 남긴다. 그래서 뒤로 가기는 앞 화면으로, 목록에서는 보던 자리로 간다.
const LIST = () => (homeDoc && state.region === boot.region.slug ? boot.base : `${boot.base}r/${state.region}/`);
function addr() {
  if (memo?.got && shared) return shared;
  if (!memo) return LIST();
  const s = memo.now, v = memo.open || memo.shut || memo.stuck ? "done" : memo.asked ? "ask" : null, q = new URLSearchParams({ d: state.date, t: state.time, ...(state.n ? { n: state.n } : {}), ...(s.code || (s.own && !s.demo) ? { s: s.id } : {}), ...(v ? { v } : {}) });
  return `${s.demo ? `${boot.base}demo/` : s.own ? `${boot.base}r/${state.region}/` : `${boot.base}s/${encodeURIComponent(s.id)}/`}#${q}`;
}
const snap = () => ({ app: 1, s: { ...state }, m: memo ? pack(memo, state, today()) : null, q: query, all, y: scrollY, known, shared, past, door: shown });
const isData = () => location.hash === "#data";
// 화면을 떠나기 전에 지금 모습(고른 시간, 스크롤 자리)을 지금 기록에 적는다
const leave = () => { if (!boot.preview && !isData()) try { history.replaceState(snap(), ""); } catch { /* 짧은 사이 너무 많이 적으면 브라우저가 막는다 */ } };
const visit = (push = true) => { if (!boot.preview) try { history[push ? "pushState" : "replaceState"]({ ...snap(), ...(push ? { y: 0 } : {}) }, "", addr()); } catch { /* 위와 같다 */ } };
async function restore(st) {
  lift();
  Object.assign(state, st.s); query = st.q; all = st.all; hits = null; known = st.known; shared = st.shared; got = null;
  if (query.trim()) hits = search(await getNames().catch(() => []), query);
  sync(); await load(st.m, st.past); scrollTo(0, st.y ?? 0);
}


// 안 연다고 확인한 가게도 벽에 남긴다. 열쇠는 동네/가게/날짜
let shutKeys = [];
try { shutKeys = JSON.parse(localStorage.getItem("checked-shut")).filter((k) => typeof k === "string" && k.slice(-10) >= today()); } catch { /* 없으면 빈 채로 시작한다 */ }
function setShut(k, on) { shutKeys = shutKeys.filter((x) => x !== k); if (on) shutKeys.push(k); try { localStorage.setItem("checked-shut", JSON.stringify(shutKeys)); } catch { /* 위와 같다 */ } }
// 연다고 확인한 가게는 그날 하루 벽에만 표시한다
let openKeys = [];
try { openKeys = JSON.parse(localStorage.getItem("checked-open")).filter((k) => typeof k === "string" && k.slice(-10) === today()); } catch { /* 위와 같다 */ }
function setOpen(k, on) { openKeys = openKeys.filter((x) => x !== k); if (on && state.date === today()) openKeys.push(k); try { localStorage.setItem("checked-open", JSON.stringify(openKeys)); } catch { /* 위와 같다 */ } }
const done = () => new Map([...shutKeys.map((k) => [k, "x"]), ...openKeys.map((k) => [k, "o"]), ...mine.filter((x) => x.checked?.on === x.date).map((x) => [keyOf(x), "o"])]);
const isHung = () => !!memo && !!find(keyOf(here1()));
// 상태가 바뀐 순간에만 팻말을 움직인다: 고르거나 다음 가게면 새로 걸리고, 확인되면 뒤집히고, 모르면 한쪽 줄이 풀린다.
let was = null;
function stage(cls, id = "") {
  if (door) { door.next = [cls, id]; return; } // 두드리기 전이면 커튼을 친 채 다음 모습만 적어 둔다
  const el = $("stage"), k = `${cls} ${id}`, fresh = was?.id !== undefined && id && was.id !== id;
  el.className = `stage ${cls}`;
  if (was?.k !== k) { void el.offsetWidth; el.classList.add(fresh ? "new" : "go"); }
  was = { k, id };
}
// 똑똑: 받은 친구 화면은 커튼이 쳐진 문으로 시작한다. 두 번 두드리거나 '바로 보기'를 누르면 답이 나온다.
// door가 있으면 두드리는 중이다: n 두드린 수, ready 답장을 다 읽었는지, next 열렸을 때의 팻말. shown은 이 화면에서 마지막으로 연 답장.
const late = !!$("stage").dataset.late; delete $("stage").dataset.first;
let door = null, shown = history.state?.door ?? null, doors = [];
try { const v = JSON.parse(localStorage.getItem(DOORS)); if (Array.isArray(v)) doors = v; } catch { /* 저장이 막혀 있으면 이 창에서만 기억한다 */ }
const oneCol = matchMedia("(max-width:599px), (max-width:1023px) and (min-height:501px)"); // style.css의 두 칸 조건과 짝이다
const doorKey = () => location.pathname + location.hash;
const boardOf = () => $("stage").querySelector(":scope > .board");
function shut() {
  lift();
  if (calm.matches || late || shown === doorKey() || doors.includes(doorKey())) return;
  stage("s-wait"); $("stage").classList.add("knock");
  door = { n: 0, ready: false, next: null, key: doorKey() };
  const b = boardOf(); b.removeAttribute("aria-hidden"); for (const x of b.children) x.setAttribute("aria-hidden", "true");
  b.insertAdjacentHTML("beforebegin", doorHead([`${timeWord(state.time)},`, "열까요?"], boot.share ? signHeard(boot.share.time, boot.share.k) : ""));
  b.insertAdjacentHTML("afterend", doorFoot()); offerEar();
  b.insertAdjacentHTML("beforeend", '<button type="button" class="rap" id="rap" aria-label="문 두드리기" aria-describedby="rapsay"></button>');
}
// 진짜로 두드리기: 문 아래의 단추를 누른 뒤에만 움직임 센서를 켠다. 문이 열리거나, 문이 화면 밖으로 나가거나, 다른 화면으로 가면 끈다.
// felt는 센서로 센 한 번이다. 떨림을 울리면 그 떨림을 또 두드림으로 들을 수 있어 울리지 않는다.
const hears = canHear(); let deaf = false, felt = false, downAt = 0, near = null;
const earSay = (k) => { const b = $("ear")?.querySelector("[data-ear]"); if (b) { b.textContent = EAR[k]; b.classList.toggle("on", ear.on); } };
const ear = earOf((k) => {
  if (k === "one" || k === "two") { felt = k === "one"; if (door) rap(false, true); else if ($("hi")) rapHi(true); if (ear.on && !door) earSay("one"); return; }
  if (k === "on") { near?.disconnect(); near = new IntersectionObserver((l) => { if (!l.at(-1).isIntersecting) ear.off(); }); near.observe($("stage").querySelector(".rap")); return earSay("on"); }
  if (felt) { felt = false; if (door && door.n < RAPS) { door.n = 0; $("rapsay").textContent = rapWord(0); } else if (!door && $("hi") && hi.n < RAPS) { hi = { ...hi, n: 0 }; $("hi").querySelector(".mat").textContent = "똑똑"; } } // 센서로 한 번만 센 것은 오래 두지 않는다
  if (k === "late") return earSay("late");
  near?.disconnect(); near = null;
  if (k === "off") return earSay("off");
  deaf = true; const p = $("ear"), mine = p?.contains(document.activeElement); if (p) p.textContent = EAR[k]; if (mine) $("stage").querySelector(".rap")?.focus({ preventScroll: true });
});
function offerEar() { if (hears && !deaf && !calm.matches && $("ear")) $("ear").hidden = false; }
function knockReal(e) { if (ear.on) return ear.off(); if (door ? door.n < RAPS : hi.n < RAPS) ear.start(e.timeStamp); }
// 문을 누른 손가락의 충격은 센서로 또 세지 않는다. 센서가 먼저 셌으면 누른 것을 세지 않는다. 빈 곳을 두드린 것은 센서로만 센다.
const twice = () => ear.on && ear.same(downAt);
for (const k of ["pointerdown", "pointerup", "keydown"]) addEventListener(k, (e) => { if (!ear.on) return; if (k === "pointerdown") downAt = e.timeStamp; else if (k === "keydown") downAt = 0; if (e.target.closest?.("button,a,input,select,summary,label") && !(k === "pointerdown" && ear.same(e.timeStamp))) { ear.touch(e.timeStamp); if (e.target.closest(".rap")) felt = false; } }, true);
document.addEventListener("visibilitychange", () => { if (document.hidden) ear.off(); }); addEventListener("pagehide", () => ear.off());
// 두드리는 화면을 걷는다. 답을 보일 때, 주소가 잘렸을 때, 다른 화면으로 갈 때 모두 여기를 지난다.
function lift() {
  ear.off(); door = null; if (!$("stage").classList.contains("knock")) return;
  $("stage").classList.remove("knock"); $("rap")?.remove(); for (const x of $("stage").querySelectorAll(".knk")) x.remove();
  const b = boardOf(); b.setAttribute("aria-hidden", "true"); for (const x of b.children) x.removeAttribute("aria-hidden");
}
// 답장을 다 읽었다. 가게 이름을 문 위에 적고, 읽어 주는 기기에는 숨어 있는 답장의 글을 그대로 옮긴다.
function ready() {
  if (!door) return;
  door.ready = true;
  const words = (q) => [...$("slip").querySelectorAll(q)].map((x) => x.textContent.trim().replace(/\s+/g, " "));
  const heard = `${words("h1,.hint,.say>div").join(" ")} 이어서 할 일: ${words(".b.go,.b.second").join(", ")}.`;
  $("stage").querySelector(".knk1").outerHTML = memo ? doorHead(atWord(dayWord(state.date, today()), state.time, "열까요?"), heard, { name: mapName(memo.now.name).bare, demo: memo.now.demo }) : doorHead([`${timeWord(state.time)},`, "열까요?"], heard);
  if (door.n >= RAPS) reveal();
}
function rap(skip, felt) {
  const d = door; if (!d || d.n >= RAPS) return;
  d.n = skip ? RAPS : d.n + 1;
  if (!skip) { if (!felt) try { navigator.vibrate?.(18); } catch { /* 떨림이 없는 기기 */ } const el = $("stage"); el.classList.remove("go", "rapped"); void el.offsetWidth; el.classList.add("rapped"); }
  $("rapsay").textContent = rapWord(d.n, d.ready);
  if (d.n < RAPS) return;
  ear.off();
  shown = d.key; doors = recall(doors, d.key); try { localStorage.setItem(DOORS, JSON.stringify(doors)); } catch { /* 위와 같다 */ }
  if (d.ready) setTimeout(() => door === d && reveal(), skip ? 0 : 280); // 두 번째 두드림이 보인 뒤에 연다
}
function reveal() {
  const b = boardOf(), next = door.next, from = b.getBoundingClientRect().height, slip = $("slip");
  lift(); was.id = next[1]; stage(...next); leave();
  const to = b.getBoundingClientRect().height;
  if (oneCol.matches && Math.abs(from - to) > 8) b.animate([{ flex: `0 0 ${from}px` }, { flex: `0 0 ${from}px`, offset: .42, easing: "cubic-bezier(.5,0,.2,1)" }, { flex: `0 0 ${to}px` }], { duration: 1150 }); // 커튼이 걷히는 것을 큰 문으로 보인 뒤, 문이 제자리로 줄며 글이 올라온다
  slip.style.pointerEvents = "none"; setTimeout(() => { slip.style.pointerEvents = ""; }, 450); // 한 번 더 두드린 손가락이 새로 나온 단추를 누르지 않게
  goTop(); focus();
}
$("stage").addEventListener("click", (e) => { if (e.target.closest("[data-ear]")) knockReal(e); else if (e.target.closest("#rap")) { if (!twice()) rap(); } else if (e.target.closest("#peep")) rap(true); });
document.addEventListener("keydown", (e) => {
  if (!door || (e.key !== "Enter" && e.key !== " ")) return;
  if (e.repeat) return e.preventDefault(); // 누르고 있는 것은 두드림이 아니다
  if (e.target === document.body || e.target.closest?.(".knk1")) { e.preventDefault(); rap(); }
});
$("stage").addEventListener("pointermove", (e) => { const b = $("stage").querySelector(".eg .board") ?? $("stage").querySelector(".board"), r = b.getBoundingClientRect(), c = (x) => Math.max(-1, Math.min(1, x)).toFixed(2); b.style.setProperty("--px", c((e.clientX - r.left) / r.width * 2 - 1)); b.style.setProperty("--py", c((e.clientY - r.top) / r.height * 2 - 1)); });
// 고를 곳과 복사 단추가 한 화면에 들어오게, 넘치는 만큼만 팻말을 줄인다(휴대폰 너비에서만)
function fit() {
  const b = $("stage").querySelector(".board"), copy = $("slip").querySelector("[data-a=copy]"); b.style.flex = "";
  if (!copy || !$("slip").querySelector(".opts") || !oneCol.matches) return;
  const h = b.getBoundingClientRect().height, over = copy.getBoundingClientRect().bottom - $("stage").getBoundingClientRect().top + 14 - innerHeight;
  if (over > 0) b.style.flex = `0 0 ${Math.max(92, Math.floor(h - over))}px`;
}
addEventListener("resize", fit);
function paint(still) {
  if (door && !memo?.got) lift(); // 받은 답장이 아닌 화면으로 바뀌었다
  if (!door) ear.off();
  stage(tone(memo), memo ? memo.now.id : "");
  $("when").textContent = planWord(state, today());
  $("slip").innerHTML = memo ? slip(memo, state, region, boot.meta, { choice, today: today(), isHung: isHung(), keeps, now: new Date() }) : pick(state, boot.regions, choice, { query, hits, all, mine: done(), base: boot.base, back: back(), week: boot.meta.week, verdict: boot.meta.verdict, hi });
  if (!still) fit();
  if (!memo) { relight(); offerEar(); }
  last = TIMES.indexOf(state.time);
  // 무대 아래 글과 제목도 지금 화면의 가게나 동네 것으로 맞춘다
  const home = homeDoc && state.region === boot.region.slug;
  $("more").innerHTML = memo ? (memo.now.own ? "" : about(memo.now, region, boot.meta, boot.signal, boot.base)) : home ? homeMore : area(region, boot.meta, boot.signal, boot.base, boot.regions);
  document.title = memo ? `${labelOf(memo.now)}, ${planWord(state, today())} | 확인했어요` : home ? homeTitle : `${region.name} 카페, 오늘 몇 시까지 열어요? | 확인했어요`;
  const yes = yesWord(state.time); $("yes").textContent = yes.text; $("yes").style.fontSize = yes.size;
  $("z").textContent = memo?.shut && !past ? "안 열어요" : memo?.got ? "지난 약속" : "다음에";
  $("cap").textContent = memo?.now.demo ? (memo.open || memo.shut || memo.got ? "" : `예시 ${hoursText(memo.now.said[0]).split("~")[1]}까지`) : memo && !memo.open && !memo.shut && !memo.got ? capOf(says(memo.now, state.date, state.time)) : "";
}
const capOf = (w) => (w.k === "open" && w.close ? `AI 말로는 ${w.close}까지` : w.k === "shut" ? "AI 말로는 안 여는 시간" : "");
// 짧은 답장 주소(a/1900-o/#…)로 들어온 친구. 번호를 가게로 바꾼 뒤 나머지는 다른 화면과 같은 길로 간다.
async function openShare() {
  // # 뒤가 아예 없으면 잘린 것이 아니라 팻말만 연 것이다. 빌드 때 지어 둔 팻말과 다음 단추를 그대로 둔다.
  if (location.hash.length < 2) { state.time = boot.share.time; memo = null; state.shop = null; $("more").innerHTML = ""; shut(); say1(...signFirst); ready(); return sync(); }
  const x = unshare(location.hash.slice(1), boot.share.k);
  if (x && (x.demo || x.date >= today())) { state.time = boot.share.time; shut(); } else lift(); // 지난 약속과 잘린 주소는 두드릴 것이 없다
  if (x?.demo) { known = null; x.slug = boot.region.slug; }
  else if (x?.no !== undefined) {
    let ids;
    try { ids = await getIds(); } catch (e) { lift(); return say1("s-no", noNet("답장을 못", e)); }
    const row = ids.shops.find((s) => s[0] === x.no);
    known = row ? { id: row[1], name: row[2], no: x.no } : null; x.slug = row?.[3];
  } else if (x) { known = null; x.slug = boot.regions.find((r) => r.no === x.region)?.slug; }
  if (!x || (!x.name && !known && !x.demo) || !boot.regions.some((r) => r.slug === x.slug)) { state.shop = null; memo = null; lift(); return say1("s-no", notice(["답장 주소가", "잘렸어요."], '<p role="alert">가게와 날짜를 읽지 못했어요. 받은 글의 주소를 처음부터 끝까지 다시 눌러 주세요. 가게 이름은 받은 글에 적혀 있어요.</p><button type="button" class="b go" data-a="pick">다른 가게 보기</button>')); }
  Object.assign(state, { region: x.slug, kind: "cafe", date: x.date, time: boot.share.time, n: x.n, shop: x.demo ? demo.alts.find((a) => a.code === x.code)?.id ?? DEMO : x.name ? TYPED + x.name : known.id });
  gotAlt = x.alt ?? null;
  if (Number.isInteger(gotAlt)) try { gotAlt = (await getIds()).shops.find((s) => s[0] === gotAlt) ?? null; } catch { gotAlt = null; }
  shared = location.href; got = x.got; past = !x.demo && x.date < today(); sync(); // 예시 답장은 언제 열어도 같은 화면이다
  await load();
  // 같은 약속으로 받은 다른 답이 이 기기에 있으면 바뀌었는지 적는다
  const prev = memo?.got && !past && sameDate(doors, boot.base, x, boot.share.time); if (prev) { memo.prev = prev; paint(); }
  ready();
}
const say1 = (cls, html) => { stage(cls); $("slip").innerHTML = html; };
const noNet = (first, e) => notice([first, "가져왔어요."], `<p role="alert">${e.name === "AbortError" ? "8초를 기다렸는데 답이 없어요. 연결이 느린 것 같아요." : "인터넷 연결을 보고 다시 눌러 주세요."}</p><button type="button" class="b go" data-a="retry">다시 가져오기</button><div class="r"><button type="button" class="b t" data-a="pick">다른 가게</button></div>`);
async function load(from = null, was = false) {
  const want = state.region, me = ++turn; if (want !== hi.r) hi = { i: 0, n: 0, r: want }; stuckLoad = [from, was];
  if ($("here")) $("here").innerHTML = here(boot.signal, want);
  if (!cache[want] && !(boot.share && got)) say1("s-wait", notice(["가게를", "불러와요."]));
  try { region = await getRegion(want); } catch (e) {
    if (me !== turn) return;
    memo = null; lift(); say1("s-no", noNet("가게를 못", e)); goTop();
    return;
  }
  if (me !== turn) return;
  choice = choices(region.shops, state);
  // 목록에 없는 가게(직접 친 이름, 다음 주에 빠진 가게)도 지도 확인과 답장은 된다
  const shop = state.shop === DEMO ? demo : state.shop?.startsWith(DEMO2) ? demo.alts.find((a) => a.id === state.shop) ?? demo : state.shop ? choice.ok.find((s) => s.id === state.shop) ?? (got || from ? region.shops.find((s) => s.id === state.shop) : null) ?? (!got && choice.out.some((x) => x.shop.id === state.shop) ? null : { ...own(state.shop, state.region), ...(known?.id === state.shop ? known : {}) }) : null; // 받은 답장은 그날 쉬는 가게라도 그대로 보여 준다
  const off = state.shop && !shop && choice.out.find((x) => x.shop.id === state.shop); // 고른 가게가 그날 쉬거나, 영업 신고를 못 정해 벽에서 뺀 가게다
  if (!shop) state.shop = null;
  if (from?.memo?.got) past = was;
  memo = (shop && got && unseal(got, shop, state.time, state.date)) || (shop && from && unpack(from, [...region.shops, shop], from.on)) || (shop ? start(shop) : null); got = null;
  // 보낸 사람이 답장에 넣은 대안. 다음 주 자료에서 빠졌으면 이름만 보여 준다.
  if (memo?.got && gotAlt) memo.alt = { shop: typeof gotAlt === "string" ? demo.alts.find((a) => a.code === gotAlt) : region.shops.find((s) => s.id === gotAlt[1]) ?? { ...own(gotAlt[1], state.region), name: gotAlt[2] } };
  gotAlt = null;
  // 직접 친 이름에 동네가 적혀 있으면 어느 동네인지 다시 묻지 않는다
  if (memo && shop.id.startsWith(TYPED) && !memo.got && !from) { const spot = placeOf(shop.name, true); if (spot?.slug === state.region) Object.assign(memo, { here: true, zone: spot.zone }); }
  // 걸어 둔 약속을 그날 다시 열었다. 예전에 본 답이 묵었으면 그 말을 앞에 적고, 새로 답하면 견줘 준다.
  if (memo && !memo.got && !from) { const x = find(keyOf(here1())), p = x && seenAt(x); if (p && isOld(p, x, new Date())) memo.prev = { k: "o", ...p, told: !x.checked }; }
  if (memo?.got) memo.past = past; else if (state.date < today()) { past = false; state.date = today(); sync(); return load(); }
  hold(); paint();
  if (off) $("found").insertAdjacentHTML("afterbegin", offWord(off));
}
const focus = () => $("slip").querySelector("h1")?.focus({ preventScroll: true });
const goTop = () => { if ($("stage").getBoundingClientRect().top < 0) $("stage").scrollIntoView(); };

// 이름으로 찾기: 처음 칠 때 한 번만 모든 동네의 이름을 받는다.
let names = null, asking = null;
async function getNames() {
  if (names) return names;
  if (boot.preview) return (names = boot.regions.flatMap((r) => cache[r.slug].shops.map((s) => ({ id: s.id, name: s.name, st: s.permit?.status, said: s.said, k: s.leaves.includes(KINDS.cafe.leaves[0]) ? "cafe" : "meal", region: r.slug, regionName: r.name }))));
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  asking ??= fetch(`${boot.base}data/names.json`, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { asking = null; throw e; }).finally(() => clearTimeout(timer));
  return (names = await asking);
}
// 첫 화면의 문: hi.i 몇 번째 문, hi.n 두드린 수. 사람이 시간을 밀거나 동네를 바꾸면 커튼을 다시 친다. 막대가 저절로 움직이는 동안에는 그대로 둔다.
let hi = { i: 0, n: 0 };
function showHi(next) {
  ear.off(); hi = next; const el = $("hi"); if (!el || !choice) return;
  el.outerHTML = hiDoor(choice.ok, { ...state, base: boot.base, week: boot.meta.week }, hi); offerEar();
}
function rapHi(felt) {
  if (hi.n >= RAPS) return;
  const n = hi.n + 1, eg = $("hi").querySelector(".eg"); if (!felt) try { navigator.vibrate?.(18); } catch { /* 떨림이 없는 기기 */ }
  hi = { ...hi, n }; eg.classList.remove("rapped"); void eg.offsetWidth; eg.classList.add("rapped");
  if (n < RAPS) return void (eg.querySelector(".mat").textContent = "한 번만 더!");
  ear.off(); const at = hi; setTimeout(() => { if (hi !== at || !$("hi")) return; const old = $("hi").querySelector(".room"); showHi(at); opened(old); }, 260); // 두 번째 두드림이 보인 뒤에 연다
}
// 새로 그린 문은 이미 열려 있다. 커튼이 걷히는 움직임이 보이게 닫힌 모습에서 한 번 출발한다.
function opened() {
  const eg = $("hi").querySelector(".eg"), k = eg.className; if (!calm.matches) { eg.className = "eg s-wait"; void eg.offsetWidth; eg.className = `${k} go`; }
  $("hi").querySelector(".b.go").focus({ preventScroll: true });
}
// 동네 불빛(첫 화면에만 있다). 시간이 바뀌면 창문은 그대로 두고 불만 켜고 끈다. 날짜가 바뀌면 줄을 다시 세운다.
let litDate = "", win = null;
function relight(time = state.time) {
  if (!boot.street || !$("rows")) return;
  const o = { date: state.date, time }, st = boot.street;
  if (litDate !== o.date) { litDate = o.date; $("rows").innerHTML = streetRows(st, o); if (win) $("rows").querySelector(`[data-w="${CSS.escape(win.id)}"]`)?.setAttribute("aria-pressed", "true"); }
  const at = new Map(st.flatMap((r) => r.shops).map((s) => [s.id, s]));
  for (const el of $("rows").querySelectorAll(".win")) { const s = at.get(el.dataset.w), k = `win ${lit(s, o)}`; if (el.className !== k) el.className = k; el.setAttribute("aria-label", `${s.name}, ${winWord(s, o)}`); }
  const n = lights(st, o); for (const el of $("rows").querySelectorAll("[data-n]")) el.innerHTML = litWord(n[el.dataset.n]);
  $("t2").value = TIMES.indexOf(time); $("t2").setAttribute("aria-valuetext", timeWord(time)); $("hour2").textContent = timeWord(time); $("t2").closest(".slide").dataset.p = partOf(time);
  if (win) $("winsay").innerHTML = winNote(win, win.r, o, boot.meta.week);
}
if (boot.street) {
  $("street").addEventListener("input", ({ target: t }) => { if (t.id !== "t2" || !$("t")) return; $("t").value = t.value; $("t").dispatchEvent(new Event("input", { bubbles: true })); });
  $("street").addEventListener("click", async (e) => {
    const w = e.target.closest("[data-w]"), go = e.target.closest("[data-go]");
    if (w) {
      for (const r of boot.street) for (const s of r.shops) if (s.id === w.dataset.w) win = { ...s, r };
      $("rows").querySelector("[aria-pressed]")?.removeAttribute("aria-pressed"); w.setAttribute("aria-pressed", "true"); return relight();
    }
    if (!go) return;
    adopt(); leave(); Object.assign(state, { region: go.dataset.r, shop: go.dataset.go, kind: "cafe" }); query = ""; hits = null; all = false;
    await load(); visit(); goTop(); focus();
  });
}
const showFound = () => { $("found").innerHTML = found(state, boot.regions, choice, { query, hits, all, mine: done() }); };
// 막대를 밀면 문에 걸린 팻말도 그 힘만큼 흔들리다 멎는다. 움직임 줄이기를 켰으면 가만히 있다.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let sway = 0, speed = 0, swaying = 0, last = 0;
function push(i) {
  if (!calm.matches) speed = Math.max(-3, Math.min(3, speed + (i - last) * .9));
  last = i; if (speed && !swaying) swaying = requestAnimationFrame(swing);
}
function swing() {
  speed = (speed - sway * .035) * .95; sway += speed;
  const rest = Math.abs(sway) < .05 && Math.abs(speed) < .05; if (rest) sway = speed = 0;
  $("slip").querySelector(".eg .board")?.style.setProperty("--sw", `${sway.toFixed(2)}deg`);
  swaying = rest ? 0 : requestAnimationFrame(swing);
}
// 시간을 밀면 벽은 그대로 두고, 뜻이 바뀐 팻말만 그 자리에서 뒤집는다. 처음 한 번은 스스로 밀어 보여 준다.
function retime(time) {
  const o = { ...state, time }, ok = done(), big = $("slip").querySelector(".big span:last-child"); if (!$("sum")) return;
  big.textContent = meetWord(time); $("t").closest(".slide").dataset.p = partOf(time); push(TIMES.indexOf(time)); $("sum").innerHTML = count(choice.ok, o, whereWord(o, boot.regions)); $("hour").textContent = timeWord(time); $("t").setAttribute("aria-valuetext", timeWord(time));
  $("when").textContent = planWord(o, today()); relight(time);
  const at = new Map((hits?.length ? hits : choice.ok).map((s) => [s.id, s]));
  let n = 0;
  for (const el of $("found").querySelectorAll(".tg")) {
    const s = at.get(el.dataset.pick); if (!s || el.classList.contains("mine1")) continue;
    const t = tag(s, o, ok.get(`${el.dataset.r}/${s.id}/${o.date}`), el.dataset.side), k = el.classList[1];
    if (el.innerHTML === t.html && el.className === t.cls) continue;
    el.innerHTML = t.html; el.className = t.cls; el.setAttribute("aria-label", t.label);
    if (el.classList[1] !== k) { void el.offsetWidth; el.style.setProperty("--d", `${Math.min(n++, 8) * 25}ms`); el.classList.add("turn"); }
  }
}
// 시간이 저절로 움직이는 동안 누르면 그 자리에서 멈춘다. 팻말을 눌렀으면 그때 보이던 시각을 약속 시각으로 삼고, 다른 곳을 눌렀으면 원래 시각으로 돌아간다.
let sweep = null, frozen = null;
const stopSweep = () => { if (sweep) { clearInterval(sweep); sweep = null; if ($("t")) { $("t").value = TIMES.indexOf(state.time); retime(state.time); } } frozen = null; };
const freeze = () => { if (sweep && $("t")) { clearInterval(sweep); sweep = null; frozen = TIMES[$("t").value]; } };
const thaw = () => setTimeout(() => { if (frozen === null) return; frozen = null; if ($("t")) { $("t").value = TIMES.indexOf(state.time); retime(state.time); } }, 60);
const adopt = () => { if (frozen !== null) { state.time = frozen; frozen = null; $("time").value = state.time; } };
function intro() {
  // 첫 화면에서, 이 기기에 처음 왔을 때 한 번만 보여 준다
  if (memo || !$("t") || !homeDoc || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try { if (localStorage.getItem("checked-seen")) return; localStorage.setItem("checked-seen", "1"); } catch { /* 저장이 막혀 있으면 올 때마다 보여 준다 */ }
  const end = TIMES.indexOf(state.time); let i = Math.max(0, end - 10); if (i === end) return;
  $("t").value = i; retime(TIMES[i]);
  sweep = setInterval(() => { i++; if (!$("t")) { clearInterval(sweep); sweep = null; return; } $("t").value = i; retime(TIMES[i]); if (i >= end) { clearInterval(sweep); sweep = null; } }, 170);
}
addEventListener("pointerdown", freeze, true); addEventListener("keydown", freeze, true);
for (const k of ["pointerup", "pointercancel", "keyup"]) addEventListener(k, thaw, true);
$("slip").addEventListener("input", async ({ target: t }) => {
  if (t.id === "t") { frozen = null; state.time = TIMES[t.value]; $("time").value = state.time; $("sum").setAttribute("aria-live", "polite"); choice = choices(region.shops, state); if (hi.n) showHi({ i: hi.i, n: 0, r: hi.r }); return retime(state.time); }
  if (t.id !== "q") return;
  query = t.value;
  if (query.trim() && !names) { hits = null; showFound(); }
  try { const list = query.trim() ? await getNames() : []; hits = search(list, query); }
  catch { if ($("found") && query.trim()) $("found").innerHTML = `<p class="hint" role="alert"><b>이름 목록을 못 가져왔어요.</b><br>연결을 보고 다시 찾거나, 친 이름 그대로 확인할 수 있어요.</p><button type="button" class="b second" data-again-find>다시 찾기</button>${mineOwn(query)}`; return; }
  if ($("found")) showFound();
});

$("ask").addEventListener("submit", (e) => { e.preventDefault(); $("plan").open = false; $("plan").querySelector("summary").focus(); });
$("ask").addEventListener("change", ({ target: { name, value } }) => {
  if (name === "date" && (!value || value < today())) { $("date").value = state.date; return; }
  state[name] = value;
  load().then(() => visit(false));
});
document.querySelector(".top .brand").addEventListener("click", async (e) => { e.preventDefault(); if (!homeDoc) return void (location.href = boot.base); leave(); memo = null; state.shop = null; state.region = boot.region.slug; query = ""; hits = null; await load(); visit(); goTop(); focus(); });
document.addEventListener("click", (e) => { if ($("plan").open && !$("plan").contains(e.target)) $("plan").open = false; });
$("slip").addEventListener("click", async (e) => {
  if (e.target.closest("[data-rap]")) return twice() ? undefined : rapHi();
  if (e.target.closest("[data-next]")) { showHi({ i: hi.i + 1, n: 0, r: hi.r }); return $("hi").querySelector("[data-rap]")?.focus({ preventScroll: true }); }
  if (e.target.closest("[data-pick],[data-demo]")) adopt();
  if (e.target.closest("[data-demo]")) { e.preventDefault(); leave(); state.shop = DEMO; query = ""; hits = null; await load(); visit(); goTop(); return focus(); }
  const p = e.target.closest("[data-pick]");
  if (p) {
    leave();
    const s = (await getNames().catch(() => []))?.find((x) => x.id === p.dataset.pick);
    state.region = p.dataset.r || state.region; state.shop = p.dataset.pick;
    if (query.trim() && s) state.kind = s.k;
    query = ""; hits = null; all = false;
    await load(); visit(); goTop(); return focus();
  }
  const w = e.target.closest("[data-own]")?.dataset.own;
  if (w) { leave(); const spot = placeOf(w, true); if (spot?.slug) try { await getRegion(spot.slug); state.region = spot.slug; } catch { /* 못 받으면 나중에 동네를 묻는다 */ } state.shop = TYPED + w; state.kind = "cafe"; query = ""; hits = null; await load(); visit(); goTop(); return focus(); }
  if (e.target.closest("[data-again-find]")) return void $("q").dispatchEvent(new Event("input", { bubbles: true }));
  if (e.target.closest("[data-all]")) { all = true; return showFound(); }
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a;
  if (a === "retry") { if (boot.share && !memo && !state.shop) return openShare(); await load(...stuckLoad); return visit(false); }
  if (a === "pick") { leave(); memo = null; got = null; state.shop = null; if (!cache[state.region]) state.region = boot.region.slug; await load(); visit(); goTop(); return focus(); }
  if (a === "resume") { leave(); const v = saved; Object.assign(state, v.state); query = ""; hits = null; sync(); await load(v); visit(); goTop(); return focus(); }
  if (a === "forget") { forget(); paint(); return focus(); }
  if (a === "peer") { leave(); shared = answerLink() || null; const alt = more().alt; memo = unseal(seal(memo, today()), memo.now, state.time, state.date); if (alt) memo.alt = { shop: alt.shop }; paint(); visit(); shut(); if (door) { stage(tone(memo), memo.now.id); ready(); } goTop(); return ($("stage").querySelector(".knk1 h1") ?? $("slip").querySelector("h1")).focus({ preventScroll: true }); }
  if (a === "again") { leave(); past = false; state.date = today(); sync(); return load().then(() => { visit(); goTop(); focus(); }); }
  // 묵은 답을 다시 본다. 지도는 링크가 열고, 화면은 같은 가게의 "지도에 뭐래요?"로 넘어간다.
  if (a === "recheck") { leave(); const prev = seenOf(memo); past = false; await load(); return recheck(prev); }
  if (a === "by") { memo = answer(memo, "by", { value: b.dataset.x }); if (memo.open) keep(); hold(); paint(); leave(); $("slip").querySelector(".fix")?.setAttribute("open", ""); return $("slip").querySelector(`.chip[data-x=${b.dataset.x}]`)?.focus({ preventScroll: true }); }
  if (["alt", "more"].includes(a)) { const x = b.dataset.x, top = scrollY; memo = answer(memo, a, { value: x }); hold(); paint(true); if (a === "alt") fit(); if (a === "more") $("slip").querySelector(".fix")?.setAttribute("open", ""); scrollTo(0, top); const low = Math.min($("slip").querySelector("[data-a=copy]").getBoundingClientRect().bottom + 14 - innerHeight, $("slip").querySelector("h1").getBoundingClientRect().top - 8); /* 제목이 잘리지 않는 데까지만 민다 */ if (a === "alt" && low > 0) scrollTo({ top: top + low, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); leave(); return (a === "alt" ? [...$("slip").querySelectorAll(".opt")].find((e) => e.dataset.x === x) : $("slip").querySelector(".opt"))?.focus({ preventScroll: true }); }
  // 직접 친 가게는 어느 동네인지 먼저 듣는다. 아는 동네면 그때부터 그 동네 가게로 바꾸기를 권할 수 있다.
  const asksTown = b.dataset.by === "town" || a === "town-find", town = asksTown ? $("town").value.trim() : "";
  if (asksTown && !town) { e.preventDefault(); $("need").textContent = "동네나 역 이름을 먼저 적어 주세요."; return $("town").focus(); }
  if (a === "hang") { setMine(hang(mine, { ...here1(), ...(memo.open && !memo.got ? { checked: { on: today(), at: memo.at, by: memo.by, last: memo.last } } : memo.got && (memo.open || memo.stuck) ? { told: { ...seenOf(memo), by: memo.by } } : {}) })); paint(); return leave(); }
  if (a === "copy") {
    const text = message(memo, { day: dayWord(state.date), time: timeWord(state.time), n: state.n, alt: more().alt, ref: more().ref, url: answerLink() });
    try { await navigator.clipboard.writeText(text); $("ok").textContent = "복사했어요. 단톡방에 붙여 넣으세요."; if ($("peer")) $("peer").hidden = false; }
    catch { $("slip").querySelector(".peek")?.setAttribute("open", ""); getSelection().selectAllChildren($("say")); $("ok").textContent = "복사가 막혀 있어요. 골라 둔 글을 길게 눌러 복사하세요."; }
    return;
  }
  leave();
  const said = a === "spot" && b.dataset.x ? placeOf(memo.town || memo.now.name, !memo.town)?.ask?.find((x) => x.slug === b.dataset.x) : asksTown ? placeOf(town) : null;
  if (["shut", "full", "next"].includes(a)) setMine(mine.filter((x) => x !== find(keyOf(here1()))));
  if (a === "redo" && find(keyOf(here1()))) setMine(hang(mine, { ...here1(), checked: undefined }));
  if (a === "shut") setShut(keyOf(here1()), true); else if (["redo", "open"].includes(a)) setShut(keyOf(here1()), false);
  // 대안을 지도에서 보면 그 가게의 답장으로 넘어간다. 먼저 본 가게는 답장 첫 줄에 남는다.
  if (a === "alt-ask") { const to = more().alt.shop; memo = answer(answer(memo, "next", { pool: altPool(memo, choice), at: clock(), o: state, to: to.id }), "ask", { by: "map" }); }
  else if (a === "town-find") memo = { ...memo, town, here: false, off: false, alt: undefined, page: 0 };
  else if (a === "spot") memo = { ...memo, here: false, off: true, zone: undefined, alt: undefined, page: 0, ...(memo.here ? { town: undefined } : {}) };
  else memo = answer(memo, a === "me" ? "ask" : a, { pool: altPool(memo, choice), o: state, at: clock(), value: town || b.dataset.x, to: b.dataset.x, by: a === "me" ? "me" : b.dataset.by });
  if (!memo.end) state.shop = memo.now.id;
  if (!memo.end) setOpen(keyOf(here1()), memo.open);
  if (memo.open) keep();
  hold();
  // 전화 링크가 먼저 열리도록 화면은 한 박자 뒤에 바꾼다
  setTimeout(async () => {
    if (said?.slug) try { region = await getRegion(said.slug); state.region = said.slug; choice = choices(region.shops, state); Object.assign(memo, { here: true, off: false, zone: said.zone }, said.label && memo.town ? { town: said.label } : {}); hold(); } catch { /* 못 받으면 다른 가게를 권하지 않을 뿐이다 */ }
    paint(); visit(!["seat", "town-find", "spot"].includes(a)); goTop(); focus();
  }, 0);
});
$("slip").addEventListener("input", ({ target: t }) => { if (t.id === "town") { $("need").textContent = ""; const go = $("slip").querySelector("[data-by=town]"); if (go) go.href = way(memo.now, "", t.value.trim()).map; } });
$("slip").addEventListener("keydown", (e) => { if (e.target.id === "town" && e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("slip").querySelector("[data-by=town],[data-a=town-find]").click(); } });
$("slip").addEventListener("change", ({ target: t }) => {
  if (t.dataset.f) { stopSweep(); leave(); state[t.dataset.f] = t.value; state.shop = null; all = false; return void load().then(() => visit()).then(() => $("slip").querySelector(`[data-f=${t.dataset.f}]`)?.focus({ preventScroll: true })); }
  const s = t.dataset.s;
  if (!s) return;
  if (s === "n") state.n = +t.value; else memo = answer(memo, "last", { value: t.value || null });
  keep(); hold(); paint(); leave(); if ($("slip").querySelector(".more")) $("slip").querySelector(".more").open = true;
  $("slip").querySelector(`[data-s=${s}]`)?.focus({ preventScroll: true });
});
function recheck(prev) {
  if (memo) { memo = { ...answer(memo, "ask", { by: "map" }), prev: prev ?? memo.prev }; hold(); paint(); }
  visit(); goTop(); focus();
}
$("mine").addEventListener("click", (e) => {
  const d = e.target.closest("button,[data-check]")?.dataset ?? {}, x = find(d.check ?? d.open ?? d.again ?? d.cal ?? d.drop);
  if (!x) return;
  if (d.drop) return setMine(mine.filter((y) => y !== x)), memo && paint();
  if (d.cal) {
    const url = URL.createObjectURL(new Blob([ics(x, linkOf(x))], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: url, download: `check-${x.date}.ics` }).click();
    return void setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  leave(); Object.assign(state, { region: x.region, kind: x.kind, shop: x.id, time: x.time, n: x.n || 0, date: d.again ? today() : x.date });
  if (d.check) { sync(); return void load().then(() => { recheck(); $("stage").scrollIntoView(); }); }
  sync(); load().then(() => { visit(); $("stage").scrollIntoView(); focus(); });
});
function sync() { for (const k of ["date", "time"]) $(k).value = String(state[k]); $("date").min = today(); }

// 자료 쪽(#data)은 첫 화면 문서에만 있다. 돌아가기는 왔던 화면으로 간다.
let fromHere = document.referrer.startsWith(location.origin);
const view = () => { if (!$("v-data")) return; const d = isData(); if (d) ear.off(); $("v-app").hidden = d; $("v-data").hidden = !d; if (d) scrollTo(0, 0); };
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]"); if (!a) return;
  if (a.getAttribute("href").endsWith("#data")) leave();
  if (a.getAttribute("href") === "#app") { e.preventDefault(); if (fromHere) history.back(); else location.href = boot.base; }
});
// 주소만 보고 화면을 연다. 첫 주소는 늘 첫 화면이고, 하다 만 답장은 거기서 '이어서 보기'로 연다.
async function route() {
  if (boot.share && location.pathname.startsWith(`${boot.base}a/`)) return openShare();
  readHash(); sync();
  const same = saved && new URLSearchParams(location.hash.slice(1)).get("v") && ["region", "date", "time", "shop"].every((k) => saved.state[k] === state[k]);
  await load(same ? saved : null); leave();
}
if (!boot.preview) {
  history.scrollRestoration = "manual";
  addEventListener("popstate", (e) => { stopSweep(); if (isData()) { fromHere = true; return view(); } view(); e.state?.app && !(boot.share && location.pathname.startsWith(`${boot.base}a/`) && location.href !== e.state.shared) ? restore(e.state) : route(); });
  addEventListener("pagehide", leave);
}
sync(); showMine();
const old = history.state?.app && !location.pathname.startsWith(`${boot.base}a/`) && !isData() ? history.state : null;
if (isData()) { view(); load(); } else (old ? restore(old) : route()).then(() => { if (!old) intro(); });
