/**
 * Three-way merge of persisted state between tabs. `base` is what this tab last saw in storage, `ours` is this tab's
 * state now, `theirs` is what storage holds now. Rules:
 * - a side that did not change a value loses to the side that did;
 * - lists of entities (orders, trades, posts, comments, chat, equity points) are merged by id, so nothing either tab
 *   added is lost and nothing either tab deleted comes back;
 * - maps merge key by key, recursively;
 * - scalars changed on both sides: this tab (the last writer) wins.
 */
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Sort direction and cap for the app's known entity lists, by key. `key` names the identity field when it isn't `id`.
 * The game logs have NO cap here: a cap would drop events depending on which tab merged last. They are kept small
 * deterministically by lib/game/rules.ts (compactXpLog, pruneHeartLog, pruneFreezeLog) instead.
 */
const LISTS: Record<string, { dir: "asc" | "desc"; by: string; cap?: number; key?: string; tie?: boolean }> = {
  orders: { dir: "desc", by: "at" },
  trades: { dir: "desc", by: "at", cap: 500 },
  posts: { dir: "desc", by: "at" },
  chat: { dir: "asc", by: "at", cap: 100 },
  equityHistory: { dir: "asc", by: "t", cap: 3000 },
  // game mode: event logs merged by id, so two tabs' XP, hearts and freezes are never lost or doubled
  xpLog: { dir: "asc", by: "at", tie: true },
  heartLog: { dir: "asc", by: "at", tie: true },
  freezeLog: { dir: "asc", by: "at", tie: true },
  // league.history: one closed week per weekId
  history: { dir: "asc", by: "weekId", key: "weekId", tie: true },
};

const keyOf = (x: unknown, key?: string): string => (isRec(x) ? String((key ? x[key] : undefined) ?? x.id ?? x.t ?? JSON.stringify(x)) : JSON.stringify(x));
const cmp = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);

function mergeList(base: unknown[], ours: unknown[], theirs: unknown[], name: string): unknown[] {
  const key = LISTS[name]?.key;
  const idx = (a: unknown[]) => new Map(a.map((x) => [keyOf(x, key), x] as const));
  const b = idx(base), o = idx(ours), t = idx(theirs);
  const out = new Map<string, unknown>();
  for (const k of new Set([...t.keys(), ...o.keys()])) {
    const inB = b.has(k), inO = o.has(k), inT = t.has(k);
    if (inO && inT) out.set(k, merge3(b.get(k), o.get(k), t.get(k), name));
    else if (inO) {
      if (!inB || !same(o.get(k), b.get(k))) out.set(k, o.get(k)); // new from us, or changed by us after they deleted it
    } else if (inT) {
      if (!inB || !same(t.get(k), b.get(k))) out.set(k, t.get(k)); // new from them, or changed by them after we deleted it
    }
  }
  let list = [...out.values()];
  const spec = LISTS[name];
  if (spec && list.every((x) => isRec(x) && (typeof x[spec.by] === "number" || (spec.key && typeof x[spec.by] === "string")))) {
    list.sort((x, y) => cmp((x as Rec)[spec.by], (y as Rec)[spec.by]) || (spec.tie ? cmp(keyOf(x, spec.key), keyOf(y, spec.key)) : 0));
    if (spec.dir === "desc") list.reverse();
    if (spec.cap) list = spec.dir === "desc" ? list.slice(0, spec.cap) : list.slice(-spec.cap);
  } else if (!spec && list.length && list.every((x) => isRec(x) && typeof x.at === "number")) {
    list.sort((x, y) => ((x as Rec).at as number) - ((y as Rec).at as number)); // comment lists
  }
  return list;
}

export function merge3(base: unknown, ours: unknown, theirs: unknown, name = ""): unknown {
  if (same(ours, base)) return theirs;
  if (same(theirs, base)) return ours;
  if (same(ours, theirs)) return ours;
  if (Array.isArray(ours) && Array.isArray(theirs)) return mergeList(Array.isArray(base) ? base : [], ours, theirs, name);
  if (isRec(ours) && isRec(theirs)) {
    const b = isRec(base) ? base : {};
    const out: Rec = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
      const inO = k in ours, inT = k in theirs, inB = k in b;
      if (inO && inT) out[k] = merge3(b[k], ours[k], theirs[k], k);
      else if (inO) {
        if (!inB || !same(ours[k], b[k])) out[k] = ours[k];
      } else if (!inB || !same(theirs[k], b[k])) out[k] = theirs[k];
    }
    return out;
  }
  return ours;
}

/**
 * Values derived from merged lists, recomputed after every merge so storage never holds a stale copy: `xp` is always
 * the sum of `xpLog` (two tabs that each added XP would otherwise keep only the last writer's total).
 */
function derive(state: unknown): unknown {
  if (isRec(state) && Array.isArray(state.xpLog)) {
    let xp = 0;
    for (const e of state.xpLog) if (isRec(e) && typeof e.amount === "number" && Number.isFinite(e.amount) && e.amount > 0 && typeof e.at === "number" && Number.isFinite(e.at)) xp += e.amount;
    return { ...state, xp };
  }
  return state;
}

/** Merge three raw persisted blobs ({ state, version }). Falls back to ours if anything does not parse. */
export function mergeRaw(baseRaw: string | null, oursRaw: string, theirsRaw: string): string {
  try {
    const t = JSON.parse(theirsRaw), o = JSON.parse(oursRaw);
    const b = baseRaw ? JSON.parse(baseRaw) : { state: {} };
    return JSON.stringify({ ...t, state: derive(merge3(b.state ?? {}, o.state, t.state)) });
  } catch {
    return oursRaw;
  }
}
