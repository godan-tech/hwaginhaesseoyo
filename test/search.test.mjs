// node --test  이름으로 찾기: 낱말 차례가 바뀌거나 붙여 쳐도 찾고, 없는 이름은 지어내지 않는지.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { search } from "../app/view.mjs";

const data = JSON.parse(readFileSync(fileURLToPath(new URL("../data/genrank.json", import.meta.url)), "utf8"));
const all = Object.values(data).flatMap((v) => (Array.isArray(v) ? v : [])).flatMap((r) => r.shops ?? []);
const names = (q) => search(all, q).map((s) => s.name);

test("차례를 바꿔 쳐도 같은 가게가 나온다", () => {
  assert.ok(all.length > 300);
  for (const q of ["어니언 성수", "성수 어니언", "성수어니언", "어니언성수"]) assert.equal(names(q)[0], "어니언 성수", q);
});
test("모든 가게가 제 이름으로 맨 앞 여덟 곳 안에 나온다", () => {
  for (const s of all) assert.ok(search(all, s.name).some((x) => x.name === s.name), s.name);
});
test("그대로 맞는 이름이 먼저다", () => {
  const list = [{ name: "성수 나무 어니언" }, { name: "어니언 성수" }];
  assert.equal(search(list, "어니언 성수")[0].name, "어니언 성수");
});
test("없는 이름과 빈칸은 아무것도 내지 않는다", () => { for (const q of ["없는가게이름", "성수 없는이름", "  "]) assert.deepEqual(names(q), []); });
