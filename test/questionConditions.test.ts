import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import * as requestService from "../src/services/request.service";

/**
 * DD-1094 point 2: a "show only if" rule on one question of a screen
 * (typeCondition QUESTION, targetQuestionRef). Q1 "Do you offer private health
 * insurance?" on screen 1; screen 2 has Q2 "Which provider?" (shown if Q1 =
 * Yes, required) and Q3 (always shown).
 */

const question = (
    id: string, type: FEEDBACKAPPANSWERTYPE, page: number,
    extra: Partial<NativeQuestion> = {},
): NativeQuestion => ({
    id, title: `Q${id}`, type, questionType: {conf: null} as any, ref: `q${id}`, require: false,
    external_id: "", value: [], defaultValue: "",
    appId: "app-id", followup: false, position: Number(id), assets: {}, refMetric: "", integrationId: "integration-1",
    integrationPageId: `page-${page}`, generatedAt: null, updatedAt: null, status: "ACTIVE", followupQuestion: [],
    ...extra,
} as NativeQuestion);

const rule = (target: string, extra: Record<string, any> = {}) => ({
    id: `r-${target}`, questionRef: "q1", typeCondition: "QUESTION", typeOperator: "EQUAL", value: ["Yes"],
    transition: "ALLOW", transitionDestiny: "", status: "ACTIVE", integrationPageId: "page-2", position: 0,
    option: [], targetQuestionRef: target, ...extra,
});

describe("conditions on one question of a screen", () => {
    let sendSpy: ReturnType<typeof jest.spyOn>;
    let logSpy: ReturnType<typeof jest.spyOn>;
    let errSpy: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        document.body.innerHTML = '<div id="form-container"></div>';
        logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
        sendSpy = jest.spyOn(requestService, "sendFeedback").mockResolvedValue("session-1" as never);
    });

    afterEach(() => {
        sendSpy.mockRestore();
        logSpy.mockRestore();
        errSpy.mockRestore();
    });

    const setupForm = (pagesOf: NativeQuestion[][], routesOf: any[][], seen: any[]): Form => {
        const questions = pagesOf.flat();
        const pages = pagesOf.map((qs, i) => new Page(`page-${i + 1}`, i + 1, "integration-1", qs, routesOf[i] || []));
        const form = new Form(new Config(), "app-id", "public-key");
        (form as any).config.set("url", "https://api.test");
        (form as any).formData = new FormData(
            "form-1", "Test Form", "", "MAGICFORM", "MAGICFORM", "ACTIVE", new Date(), new Date(), null,
            "company-1", "product-1", {customIcons: false, id: "product-1"}, "user-1", {}, {},
            questions, ["en"], {}, pages,
        );
        (form as any).selector = "form-container";
        (form as any).formOptionsConfig = {
            ...(form as any).formOptionsConfig, addButton: false,
            afterSubmitEvent: (res: any) => seen.push(res),
        };
        return form;
    };

    const insurance = () => question("1", FEEDBACKAPPANSWERTYPE.RADIO, 1, {value: ["Yes", "No"]});
    const provider = () => question("2", FEEDBACKAPPANSWERTYPE.RADIO, 2, {value: ["Bupa", "AXA"], require: true});
    const other = () => question("3", FEEDBACKAPPANSWERTYPE.TEXT, 2);
    const last = () => question("4", FEEDBACKAPPANSWERTYPE.TEXT, 3);
    const answer = (name: string, v: string) => {
        document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${v}"]`)!.checked = true;
    };
    const shownRefs = (form: Form) => (form as any).history.back().questions.map((q: NativeQuestion) => q.ref);

    test("shows the question when its rule is met", async () => {
        const seen: any[] = [];
        const form = setupForm([[insurance()], [provider(), other()], [last()]], [[], [rule("q2")]], seen);
        await (form as any).generateForm("open");
        answer("q1", "Yes");
        await form.send();
        expect(shownRefs(form)).toEqual(["q2", "q3"]);
        expect(document.querySelector('input[name="q2"]')).not.toBeNull();
    });

    test("hides it otherwise: not required, no answer sent, the rest of the screen shows", async () => {
        const seen: any[] = [];
        const form = setupForm([[insurance()], [provider(), other()], [last()]], [[], [rule("q2")]], seen);
        await (form as any).generateForm("open");
        answer("q1", "No");
        await form.send();
        expect(shownRefs(form)).toEqual(["q3"]);
        expect(document.querySelector('input[name="q2"]')).toBeNull();

        await form.send();
        expect(seen.map((s) => s.error)).toEqual([null, null]);
        expect(shownRefs(form)).toEqual(["q4"]);
        const sent = (sendSpy.mock.calls[1][1] as any).feedback.answers as any[];
        expect(sent.some((a) => a.key === "q2")).toBe(false);
    });

    test("skip if (NEXT) hides the question when the rule is met", async () => {
        const seen: any[] = [];
        const form = setupForm([[insurance()], [provider(), other()], [last()]],
            [[], [rule("q2", {transition: "NEXT", value: ["No"]})]], seen);
        await (form as any).generateForm("open");
        answer("q1", "No");
        await form.send();
        expect(shownRefs(form)).toEqual(["q3"]);
    });

    test("a screen whose questions are all hidden is skipped", async () => {
        const seen: any[] = [];
        const form = setupForm([[insurance()], [provider(), other()], [last()]], [[], [rule("q2"), rule("q3")]], seen);
        await (form as any).generateForm("open");
        answer("q1", "No");
        await form.send();
        expect(seen[0].error).toBeNull();
        expect(shownRefs(form)).toEqual(["q4"]);
    });

    test("a screen rule still hides the whole screen", async () => {
        const seen: any[] = [];
        const screenRule = rule("", {typeCondition: "PRECONDITIONAL", targetQuestionRef: undefined, value: ["Maybe"]});
        const form = setupForm([[insurance()], [provider(), other()], [last()]], [[], [screenRule]], seen);
        await (form as any).generateForm("open");
        answer("q1", "Yes");
        await form.send();
        expect(shownRefs(form)).toEqual(["q4"]);
    });

    test("going back and changing the answer shows the question again", async () => {
        const seen: any[] = [];
        const form = setupForm([[insurance()], [provider(), other()], [last()]], [[], [rule("q2")]], seen);
        await (form as any).generateForm("open");
        answer("q1", "No");
        await form.send();
        expect(shownRefs(form)).toEqual(["q3"]);

        await form.back();
        answer("q1", "Yes");
        await form.send();
        expect(shownRefs(form)).toEqual(["q2", "q3"]);
    });
});
