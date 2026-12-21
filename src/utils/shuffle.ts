/**
 * DD-1110: one random order per response. The order comes from a seed that
 * lives as long as the response, so a render after Back (or a reload, when
 * the browser keeps storage) shows the same order again.
 */

const memory = new Map<string, string>();
let activeSeed = "";

const storageKey = (appId: string) => `magicfeedback-shuffle-${appId}`;

const newSeed = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/** The seed of this response: kept in memory, and in localStorage when it works. */
export function responseSeed(appId: string): string {
    const known = memory.get(appId);
    if (known) return known;
    let seed: string | null = null;
    try {
        seed = localStorage.getItem(storageKey(appId));
    } catch (_) {
        // Safari private mode, partitioned iframes
    }
    if (!seed) {
        seed = newSeed();
        try {
            localStorage.setItem(storageKey(appId), seed);
        } catch (_) {
            // order stays stable for this page load only
        }
    }
    memory.set(appId, seed);
    return seed;
}

/** A finished response: the next one gets its own order. */
export function clearResponseSeed(appId: string) {
    memory.delete(appId);
    try {
        localStorage.removeItem(storageKey(appId));
    } catch (_) {
        // nothing kept
    }
}

/** Renderers read the seed of the form on screen from here. */
export function setActiveSeed(seed: string) {
    activeSeed = seed;
}

function hash(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function mulberry32(a: number) {
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A shuffled copy (Fisher-Yates). The input is never touched. Same seed and salt, same order. */
export function seededShuffle<T>(items: readonly T[], seed: string, salt: string): T[] {
    const out = [...items];
    const random = mulberry32(hash(`${seed}|${salt}`));
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Options of one question in this response's order (a copy). */
export function shuffleOptions<T>(options: readonly T[], ref: string): T[] {
    return seededShuffle(options, activeSeed || newSeed(), `options:${ref}`);
}

type ShufflePage = {
    id: string;
    position: number;
    shuffleWithNearby?: boolean;
    integrationPageRoutes?: {transitionDestiny?: string | null}[];
};

/**
 * Pages flagged "shuffle with nearby pages" trade positions with the other
 * flagged pages right next to them. The first and last page never move, and
 * a page with routes, or one a route points to, stays where it is (the
 * editor blocks the flag there, this guards old data).
 */
export function shufflePagePositions(pages: ShufflePage[], seed: string) {
    const sorted = [...pages].sort((a, b) => a.position - b.position);
    if (sorted.length < 4) return;
    const targets = new Set<string>();
    sorted.forEach((p) => (p.integrationPageRoutes || []).forEach((r) => r.transitionDestiny && targets.add(r.transitionDestiny)));
    const movable = (p: ShufflePage, i: number) =>
        p.shuffleWithNearby === true && i > 0 && i < sorted.length - 1 &&
        !(p.integrationPageRoutes?.length) && !targets.has(p.id);

    let i = 0;
    while (i < sorted.length) {
        if (!movable(sorted[i], i)) { i++; continue; }
        let j = i;
        while (j + 1 < sorted.length && movable(sorted[j + 1], j + 1)) j++;
        const group = sorted.slice(i, j + 1);
        if (group.length > 1) {
            // Ordered by id first, so the result depends on the seed only and
            // running this again on an already shuffled survey changes nothing.
            const slots = group.map((p) => p.position);
            const byId = [...group].sort((a, b) => (a.id < b.id ? -1 : 1));
            seededShuffle(byId, seed, `pages:${byId.map((p) => p.id).join(",")}`).forEach((p, k) => { p.position = slots[k]; });
        }
        i = j + 1;
    }
}
