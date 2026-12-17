import {describe, it, expect} from "@jest/globals";
import {seededShuffle, shuffleOptions, setActiveSeed, shufflePagePositions} from "../src/utils/shuffle";

const page = (id: string, position: number, flag = true, routes: any[] = []) =>
    ({id, position, shuffleWithNearby: flag, integrationPageRoutes: routes});

describe("DD-1110 shuffle", () => {
    it("keeps the same order for the same seed and never touches the input", () => {
        const input = ["a", "b", "c", "d", "e", "f"];
        const copy = [...input];
        expect(seededShuffle(input, "s1", "q")).toEqual(seededShuffle(input, "s1", "q"));
        expect(input).toEqual(copy);
    });

    it("gives different orders for different seeds", () => {
        const input = Array.from({length: 12}, (_, i) => `o${i}`);
        const orders = new Set(["s1", "s2", "s3", "s4"].map((s) => seededShuffle(input, s, "q").join()));
        expect(orders.size).toBeGreaterThan(1);
    });

    it("shuffleOptions uses the active seed", () => {
        const input = Array.from({length: 10}, (_, i) => `o${i}`);
        setActiveSeed("x");
        const a = shuffleOptions(input, "r");
        expect(shuffleOptions(input, "r")).toEqual(a);
    });

    it("moves only flagged neighbours, never first or last", () => {
        const pages = [page("p0", 0, true), page("p1", 1), page("p2", 2), page("p3", 3), page("p4", 4), page("p5", 5, true)];
        for (const seed of ["a", "b", "c", "d", "e"]) {
            const copy = pages.map((p) => ({...p}));
            shufflePagePositions(copy, seed);
            expect(copy.find((p) => p.id === "p0")!.position).toBe(0);
            expect(copy.find((p) => p.id === "p5")!.position).toBe(5);
            expect(copy.map((p) => p.position).sort()).toEqual([0, 1, 2, 3, 4, 5]);
            const again = copy.map((p) => ({...p}));
            shufflePagePositions(again, seed);
            expect(again.map((p) => p.position)).toEqual(copy.map((p) => p.position));
        }
    });

    it("leaves pages with routes, or targeted by a route, in place", () => {
        const pages = [page("p0", 0, false), page("p1", 1), page("p2", 2, true, [{transitionDestiny: "p4"}]), page("p3", 3), page("p4", 4), page("p5", 5, false)];
        shufflePagePositions(pages, "z");
        expect(pages.find((p) => p.id === "p2")!.position).toBe(2);
        expect(pages.find((p) => p.id === "p4")!.position).toBe(4);
    });
});
