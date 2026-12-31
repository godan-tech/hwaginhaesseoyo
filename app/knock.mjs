// 진짜로 두드리기: 휴대폰을 손가락 마디로 똑똑 두드린 것을 움직임 센서로 알아낸다.
// 위쪽(listen·mute)은 화면도 시계도 모르는 순수 함수라 가짜 센서 값으로 시험한다. 아래쪽(ear)만 브라우저의 센서를 켜고 끈다.
// 센서 값은 판정에 쓰는 1.2초어치만 메모리에 두고, 저장하거나 보내지 않는다.

// 두드림은 "잠잠하다가, 아주 짧게 세게 튀고, 금방 되돌아오는 것"이다. 단위는 밀리초와 m/s².
const RULE = {
  gap: [80, 700],  // 두 번 사이
  hit: 1.2,        // 책상에 둔 채로는 이만큼만 튀어도 두드림이다
  noise: 5,        // 손에 들었으면 평소 떨림의 이 배수를 넘어야 한다
  wide: 45,        // 절반 높이를 넘는 동안. 흔들기와 걸음은 이보다 길다
  still: 350,      // 첫 두드림 전에 잠잠해야 하는 동안
  calm: .9,        // 잠잠하다고 보는 움직임. 들어 올리거나 내려놓는 중이면 넘는다
  fall: .6,        // 되돌아온 뒤에 남은 움직임. 손에 들었으면 조금 되튄다
  after: 140,      // 두드린 뒤 되돌아왔는지 보고 정하느라 기다리는 동안
  even: .18,       // 두 번의 세기 비. 1초에 60번만 재서, 같은 세기로 두드려도 꼭대기가 들쭉날쭉하게 잡힌다
  back: 150,       // 이 안에 온 두 번째는 되튐일 수 있어, 첫 번째와 같은 쪽으로 절반 넘게 튀어야 센다
  turn: 1.7,       // 두드리기 전과 뒤의 기울기 차이(약 10도). 내려놓으면 넘는다
  deaf: 300,       // 화면을 손가락으로 누른 뒤 듣지 않는 동안
};
const fresh = () => ({ buf: [], seen: -Infinity, one: null, deaf: -Infinity });
const mid = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
const mid3 = (l) => ({ x: mid(l.map((s) => s.x)), y: mid(l.map((s) => s.y)), z: mid(l.map((s) => s.z)) });
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// c가 두드림 한 번의 꼭대기인지 본다. one이 있으면 두 번째일 수 있어 앞이 잠잠했는지는 묻지 않는다.
function hit(buf, c, one) {
  const span = (from, to) => buf.filter((s) => s.t >= c.t + from && s.t <= c.t + to);
  const before = span(-RULE.still, -35); if (!one && (before.length < 8 || before[0].t > c.t - RULE.still + 100)) return null;
  const base = one ? one.base : mid3(before), dev = (s) => far(s, base), p = dev(c);
  const noise = one ? one.noise : mid(before.map(dev));
  if (p < Math.max(RULE.hit, noise * RULE.noise)) return null;
  if (span(-60, 60).some((s) => (s.t < c.t ? dev(s) >= p : dev(s) > p))) return null;
  if (!one) {
    const loud = before.map(dev).sort((a, b) => a - b)[Math.floor(before.length * .9)], half = before.length >> 1;
    if (loud > RULE.calm || far(mid3(before.slice(0, half)), mid3(before.slice(half))) > RULE.calm) return null;
  }
  const at = buf.indexOf(c); let a = at, b = at;
  while (a > 0 && dev(buf[a - 1]) > p / 2) a--;
  while (b < buf.length - 1 && dev(buf[b + 1]) > p / 2) b++;
  if (buf[b].t - buf[a].t > RULE.wide) return null;
  const tail = span(50, RULE.after); if (!tail.length || mid(tail.map(dev)) > p * RULE.fall) return null;
  return { t: c.t, p, v: [c.x - base.x, c.y - base.y, c.z - base.z], base, noise, rest: mid3(tail) };
}
// 센서 값 하나를 넣으면 [다음 상태, 들은 것]을 돌려준다. 들은 것: null, "one"(한 번), "two"(똑똑), "late"(한 번 뒤로 소식이 없음)
function listen(st, s) {
  if (![s.x, s.y, s.z, s.t].every(Number.isFinite) || s.t <= (st.buf.at(-1)?.t ?? -Infinity)) return [st, null];
  if (s.t < st.deaf) return [st, null];
  const buf = [...st.buf.filter((x) => x.t > s.t - 1200), s], edge = s.t - RULE.after;
  let { one } = st, said = null, rest = -Infinity;
  for (const c of buf) {
    if (c.t <= Math.max(st.seen, rest) || c.t > edge) continue;
    if (one && c.t - one.t > RULE.gap[1]) { one = null; said = "late"; }
    if (one && c.t - one.t < RULE.gap[0]) continue;
    const h = hit(buf, c, one); if (!h) continue;
    if (!one) { one = h; said = "one"; continue; }
    const lull = mid(buf.filter((x) => x.t > one.t + 30 && x.t < c.t - 30).map((x) => far(x, one.base))), weak = Math.min(h.p, one.p);
    if (c.t - one.t < RULE.back && (h.p < one.p * .5 || h.v.reduce((n, x, i) => n + x * one.v[i], 0) <= 0)) continue;
    if (weak < Math.max(h.p, one.p) * RULE.even || lull > weak * .5 || far(h.rest, one.base) > RULE.turn) continue;
    one = null; said = "two"; rest = c.t + 300; // 똑똑 뒤의 되튐을 새 두드림으로 세지 않는다
  }
  return [{ ...st, buf, one, seen: Math.max(st.seen, edge, rest) }, said];
}
// 화면을 손가락으로 누르면 센서도 함께 튄다. 그때까지 모은 값을 버리고 잠깐 듣지 않는다.
const mute = (st, t) => ({ ...fresh(), deaf: Math.max(st.deaf, t + RULE.deaf) });

// 센서가 있는 손 기기인지. 데스크톱 브라우저는 센서가 없어도 이름은 있어서, 손가락으로 쓰는 기기인지도 본다.
const canHear = (w = globalThis) => !!w.isSecureContext && typeof w.DeviceMotionEvent === "function" && w.matchMedia("(pointer:coarse)").matches;
// say(말): "on" 듣는 중, "off" 껐음, "no" 허락 안 함, "none" 값이 안 옴, 그리고 listen이 들은 것
function ear(say, w = globalThis) {
  let st = null, wait = 0, turn = 0, last = -Infinity;
  const take = (e) => {
    const g = e.accelerationIncludingGravity, a = g && g.x !== null && g.x !== undefined ? g : e.acceleration;
    if (!st || !a || a.x === null || a.x === undefined) return;
    w.clearTimeout(wait); wait = 0;
    const [next, said] = listen(st, { t: e.timeStamp, x: a.x, y: a.y, z: a.z }); st = next;
    if (said === "one") last = st.one?.t ?? e.timeStamp;
    if (said) say(said);
  };
  const stop = () => { w.removeEventListener("devicemotion", take); w.clearTimeout(wait); wait = 0; st = null; };
  const off = (why = "off") => { const was = st || turn % 2; if (turn % 2) turn++; stop(); if (was) say(why); };
  return {
    get on() { return !!st; }, off,
    // 누른 그 자리에서 불러야 한다. 아이폰은 사용자가 누른 직후에만 허락 창을 띄운다.
    async start(now) {
      if (st || turn % 2) return;
      const me = ++turn; let ok = "granted"; // 홀수면 허락을 기다리는 중
      try { if (typeof w.DeviceMotionEvent.requestPermission === "function") ok = await w.DeviceMotionEvent.requestPermission(); } catch { ok = "denied"; }
      if (turn !== me) return; // 기다리는 동안 문이 열렸거나 화면을 떠났다
      turn++;
      if (ok !== "granted") return say("no");
      st = mute(fresh(), now); last = -Infinity; w.addEventListener("devicemotion", take);
      wait = w.setTimeout(() => off("none"), 1500);
      say("on");
    },
    touch(t) { if (st) st = mute(st, t); },
    // 방금 센서로 센 두드림이 화면에도 닿은 것인지. 같은 한 번을 두 번 세지 않는다.
    same: (t) => Math.abs(t - last) < RULE.gap[0],
  };
}

export { RULE, canHear, ear, fresh, listen, mute };
