/**
 * DD-1333: URL parameter conditions (Arbsted = X) to jump, show or skip a page,
 * and the "any of" option on ALLOW rules.
 */
import {afterEach, describe, expect, test} from "@jest/globals";
import {PageGraph} from "../src/models/pageGraphs";
import {Page} from "../src/models/page";
import {ConditionType, OperatorType, PageRoute, TransitionType} from "../src/models/pageRoute";
import {urlParamAnswer} from "../src/utils/urlParam";
import {Form} from "../src/models/form";

const route = (over: Partial<PageRoute>): PageRoute =>
    Object.assign(new PageRoute("r", "Arbsted", OperatorType.EQUAL, ["Aarhus"], TransitionType.PAGE, "p2", "p1",
        ConditionType.PARAMETER), over);

const setSearch = (search: string) => window.history.replaceState({}, "", `/${search}`);

describe("urlParamAnswer", () => {
    test("reads, trims and drops empty values", () => {
        expect(urlParamAnswer("Arbsted", "?Arbsted=%C3%85rhus%20%C3%98st")).toEqual({key: "Arbsted", value: ["Århus Øst"]});
        expect(urlParamAnswer("Arbsted", "?Arbsted=")).toBeUndefined();
        expect(urlParamAnswer("Arbsted", "?Other=1")).toBeUndefined();
    });
});

describe("PARAMETER jump rules", () => {
    afterEach(() => setSearch(""));
    const graph = () => {
        const pages = [{
            id: "p1", position: 1, integrationQuestions: [], integrationPageRoutes: [
                route({}),
                route({id: "d", typeCondition: ConditionType.DIRECT, typeOperator: OperatorType.NOEQUAL, value: [], transitionDestiny: "p3"}),
                route({id: "s", transition: TransitionType.ALLOW, transitionDestiny: null}),
            ],
        }, {id: "p2", position: 2, integrationQuestions: [], integrationPageRoutes: []},
        {id: "p3", position: 3, integrationQuestions: [], integrationPageRoutes: []}] as unknown as Page[];
        return new PageGraph(pages);
    };

    test("jumps when the parameter matches", () => {
        setSearch("?Arbsted=Aarhus");
        const g = graph();
        expect(g.findRoute(g.getNodeById("p1")!, [])?.transitionDestiny).toBe("p2");
    });
    test("falls to the otherwise route when it does not, or is missing", () => {
        const g = graph();
        setSearch("?Arbsted=Odense");
        expect(g.findRoute(g.getNodeById("p1")!, [])?.transitionDestiny).toBe("p3");
        setSearch("");
        expect(g.findRoute(g.getNodeById("p1")!, [])?.transitionDestiny).toBe("p3");
    });
});

describe("PARAMETER show / skip rules and any of", () => {
    afterEach(() => setSearch(""));
    // blockedBy is private: it only reads the history of answers
    const blocked = (routes: PageRoute[], answers: Record<string, string> = {}) => {
        const fake: any = {
            latestAnswer: (k: string) => (k in answers ? {key: k, value: [answers[k]]} : undefined),
            formData: {questions: []},
            evaluateMatrixPreconditional: () => false,
        };
        return (Form.prototype as any).blockedBy.call(fake, routes) as boolean;
    };
    const allow = (over: Partial<PageRoute>) => route({transition: TransitionType.ALLOW, transitionDestiny: null, ...over});

    test("ALLOW on a parameter shows the page only for that value", () => {
        setSearch("?Arbsted=Aarhus");
        expect(blocked([allow({})])).toBe(false);
        setSearch("?Arbsted=Odense");
        expect(blocked([allow({})])).toBe(true);
        setSearch("");
        expect(blocked([allow({})])).toBe(true);
    });
    test("NEXT on a parameter skips the page for that value", () => {
        const next = route({transition: TransitionType.NEXT, transitionDestiny: null});
        setSearch("?Arbsted=Aarhus");
        expect(blocked([next])).toBe(true);
        setSearch("?Arbsted=Odense");
        expect(blocked([next])).toBe(false);
    });
    test("any of: one met rule of the group shows the page, ALLOW rules without it still all apply", () => {
        const a = allow({questionRef: "qa", typeCondition: ConditionType.PRECONDITIONAL, value: ["Nej"], matchAny: true});
        const b = allow({questionRef: "qb", typeCondition: ConditionType.PRECONDITIONAL, value: ["Nej"], matchAny: true});
        expect(blocked([a, b], {qa: "Nej", qb: "Ja"})).toBe(false);
        expect(blocked([a, b], {qa: "Ja", qb: "Nej"})).toBe(false);
        expect(blocked([a, b], {qa: "Ja", qb: "Ja"})).toBe(true);
        const must = allow({});
        setSearch("?Arbsted=Odense");
        expect(blocked([a, b, must], {qa: "Nej"})).toBe(true);
        setSearch("?Arbsted=Aarhus");
        expect(blocked([a, b, must], {qa: "Nej"})).toBe(false);
    });
});
