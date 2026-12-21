import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeAnswer, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import {shownQuestions} from "../src/models/shownQuestions";
import * as requestService from "../src/services/request.service";

/**
 * DD-1094 (Dawn Capital): a matrix whose rows come from an earlier answer.
 * Q4 "Which countries do you employ people in?" → the per-country matrix only
 * shows the countries picked there (and that the matrix itself lists).
 */

const question = (
    id: string, type: FEEDBACKAPPANSWERTYPE, position: number,
    extra: Partial<NativeQuestion> = {},
): NativeQuestion => ({
    id, title: `Q${id}`, type, questionType: {conf: null} as any, ref: `q${id}`, require: false,
    external_id: "", value: [], defaultValue: "",
    appId: "app-id", followup: false, position, assets: {}, refMetric: "", integrationId: "integration-1",
    integrationPageId: `page-${position}`, generatedAt: null, updatedAt: null, status: "ACTIVE", followupQuestion: [],
    ...extra,
} as NativeQuestion);

const countries = () => question("1", FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE, 1, {
    value: ["United Kingdom", "Germany", "United States", "Other"],
});
const matrix = (extra: Record<string, any> = {}, require = false) => question("2", FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX, 2, {
    require,
    value: ["Under 20", "20-24", "25+"],
    assets: {options: ["Denmark", "Germany", "France", "United Kingdom"], rowsFrom: "q1", ...extra},
});

describe("shownQuestions", () => {
    const answers = (map: Record<string, any[]>) => (ref: string): NativeAnswer | undefined =>
        map[ref] ? {key: ref, value: map[ref]} : undefined;

    test("keeps only the matrix rows picked in the source question, in the matrix order", () => {
        const [shown] = shownQuestions([matrix()], answers({q1: ["United Kingdom", "Germany", "United States"]}));
        expect(shown.assets.options).toEqual(["Germany", "United Kingdom"]);
    });

    test("filters the translated rows by the same positions", () => {
        const q = matrix({optionLabels: ["Danmark", "Tyskland", "Frankrig", "Storbritannien"]});
        const [shown] = shownQuestions([q], answers({q1: ["germany ", "Denmark"]}));
        expect(shown.assets.options).toEqual(["Denmark", "Germany"]);
        expect(shown.assets.optionLabels).toEqual(["Danmark", "Tyskland"]);
    });

    test("drops the matrix when no row is left or the source was not answered", () => {
        expect(shownQuestions([matrix()], answers({q1: ["United States", "Other"]}))).toEqual([]);
        expect(shownQuestions([matrix()], answers({}))).toEqual([]);
    });

    test("leaves other questions and the original matrix untouched", () => {
        const q = matrix();
        const text = question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3);
        const shown = shownQuestions([q, text], answers({q1: ["Germany"]}));
        expect(shown[1]).toBe(text);
        expect(q.assets.options).toEqual(["Denmark", "Germany", "France", "United Kingdom"]);
        const plain = question("4", FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX, 4, {assets: {options: ["A"]}});
        expect(shownQuestions([plain], answers({}))[0]).toBe(plain);
    });
});

describe("matrix rows from an earlier answer in a survey", () => {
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

    const setupForm = (pagesOf: NativeQuestion[][], seen: any[]): Form => {
        const questions = pagesOf.flat();
        const pages = pagesOf.map((qs, i) => new Page(`page-${i + 1}`, i + 1, "integration-1", qs, []));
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

    const pick = (...values: string[]) => values.forEach((v) => {
        document.querySelector<HTMLInputElement>(`input[name="q1"][value="${v}"]`)!.checked = true;
    });
    const rows = () => Array.from(document.querySelectorAll(".magicfeedback-multi-question-matrix-label"))
        .map((l) => l.textContent);
    const shownRefs = (form: Form) => (form as any).history.back().questions.map((q: NativeQuestion) => q.ref);

    test("shows only the picked countries, and a required matrix only asks for those rows", async () => {
        const seen: any[] = [];
        const form = setupForm([[countries()], [matrix({}, true)], [question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3)]], seen);
        await (form as any).generateForm("open");
        pick("United Kingdom", "Germany", "United States");
        await form.send();

        expect(shownRefs(form)).toEqual(["q2"]);
        expect(rows()).toEqual(["Germany", "United Kingdom"]);

        document.querySelector<HTMLInputElement>('input[name="q2-Germany"][value="20-24"]')!.checked = true;
        document.querySelector<HTMLInputElement>('input[name="q2-United Kingdom"][value="25+"]')!.checked = true;
        await form.send();

        expect(seen.map((s) => s.error)).toEqual([null, null]);
        expect(shownRefs(form)).toEqual(["q3"]);
        const sent = (sendSpy.mock.calls[1][1] as any).feedback.answers as any[];
        const matrixAnswer = sent.find((a) => a.key === "q2");
        expect(JSON.parse(matrixAnswer.value[0])).toEqual([
            {key: "Germany", value: ["20-24"]},
            {key: "United Kingdom", value: ["25+"]},
        ]);
    });

    test("skips the matrix screen when no picked country is in its rows", async () => {
        const seen: any[] = [];
        const form = setupForm([[countries()], [matrix({}, true)], [question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3)]], seen);
        await (form as any).generateForm("open");
        pick("United States", "Other");
        await form.send();

        expect(seen[0].error).toBeNull();
        expect(shownRefs(form)).toEqual(["q3"]);
    });

    test("on a shared screen the hidden matrix is not required and the rest still shows", async () => {
        const seen: any[] = [];
        const other = question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3, {integrationPageId: "page-2"});
        const form = setupForm([[countries()], [matrix({}, true), other], [question("4", FEEDBACKAPPANSWERTYPE.TEXT, 4)]], seen);
        await (form as any).generateForm("open");
        pick("Other");
        await form.send();

        expect(shownRefs(form)).toEqual(["q3"]);
        expect(rows()).toEqual([]);
        await form.send();
        expect(seen.map((s) => s.error)).toEqual([null, null]);
        expect(shownRefs(form)).toEqual(["q4"]);
    });

    test("going back and changing the countries filters again from every row", async () => {
        const seen: any[] = [];
        const form = setupForm([[countries()], [matrix()], [question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3)]], seen);
        await (form as any).generateForm("open");
        pick("Germany");
        await form.send();
        expect(rows()).toEqual(["Germany"]);

        await form.back();
        pick("United Kingdom");
        await form.send();
        expect(rows()).toEqual(["Germany", "United Kingdom"]);
    });
});
