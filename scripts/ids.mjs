// 답장 주소에 이름 대신 적는 가게 번호. data/ids.json 한 줄 = [번호, 가게 id, 이름, 동네].
// 번호는 줄마다 적혀 있어서 순서를 바꾸거나 정렬해도 옛 답장이 같은 가게로 열린다. 한 번 준 번호는 바꾸지 않고, 지운 번호도 next 덕에 다시 쓰지 않는다.
export function checkIds({ next, regions, shops }) {
  for (const [what, list] of [["동네", regions], ["가게", shops]]) for (const i of [0, 1]) if (new Set(list.map((x) => x[i])).size !== list.length) throw new Error(`data/ids.json에 같은 ${what} ${i ? "id" : "번호"}가 두 번 있어요`);
  if (!shops.every(([no]) => Number.isInteger(no) && no >= 0 && no < next)) throw new Error("data/ids.json의 next는 가장 큰 번호보다 커야 해요");
}
export function addIds(ids, all) {
  checkIds(ids);
  const regions = [...ids.regions], shops = [...ids.shops], known = new Set(shops.map((x) => x[1])); let next = ids.next;
  for (const r of all) {
    if (!regions.some((x) => x[1] === r.slug)) regions.push([Math.max(-1, ...regions.map((x) => x[0])) + 1, r.slug]);
    for (const s of r.shops) if (!known.has(s.id)) { known.add(s.id); shops.push([next++, s.id, s.name, r.slug]); }
  }
  return { next, regions, shops };
}
export const idsText = (ids) => `{"next":${ids.next},\n"regions":${JSON.stringify(ids.regions)},\n"shops":[\n${ids.shops.map((x) => JSON.stringify(x)).join(",\n")}\n]}\n`;
