import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeAnswer, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import {answerDisplayText, pipeQuestions, pipeText} from "../src/models/piping";
import * as requestService from "../src/services/request.service";

/**
 * DD-1111: an earlier answer inside a later question's title / description.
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

const answer = (key: string, ...value: string[]): NativeAnswer => ({key, value});

describe("pipeText", () => {
    const lookup = (map: Record<string, string>) => (ref: string) => map[ref];

    test("replaces a token with the answer, whitespace around the ref allowed", () => {
        expect(pipeText("You said you were {{q3}}, why?", lookup({q3: "Happy"}))).toBe("You said you were Happy, why?");
        expect(pipeText("A {{  q3 }} B", lookup({q3: "x"}))).toBe("A x B");
    });

    test("uses the fallback when unanswered, empty when there is none", () => {
        expect(pipeText("You said {{q3|nothing}}.", lookup({}))).toBe("You said nothing.");
        expect(pipeText("You said {{q3}}.", lookup({}))).toBe("You said .");
    });

    test("an unknown ref is treated as unanswered", () => {
        expect(pipeText("{{nope|fallback}} / {{nope}}", lookup({q3: "Happy"}))).toBe("fallback / ");
    });

    test("text without tokens is returned as is", () => {
        expect(pipeText("No tokens {here}", lookup({}))).toBe("No tokens {here}");
    });
});

describe("answerDisplayText", () => {
    test("single choice: the label in the survey language, by option position", () => {
        const q = question("3", FEEDBACKAPPANSWERTYPE.RADIO, 3, {value: ["Feliz", "Triste"], baseValue: ["Happy", "Sad"]});
        expect(answerDisplayText(q, answer("q3", "Happy"))).toBe("Feliz");
    });

    test("single choice: translated optionLabels aligned with options", () => {
        const q = question("3", FEEDBACKAPPANSWERTYPE.SELECT, 3, {
            value: ["Happy", "Sad"], assets: {options: ["Happy", "Sad"], optionLabels: ["Glad", "Ked"]},
        });
        expect(answerDisplayText(q, answer("q3", "Sad"))).toBe("Ked");
    });

    test("single choice: the raw value when there is no translation", () => {
        const q = question("3", FEEDBACKAPPANSWERTYPE.RADIO, 3, {value: ["Happy", "Sad"]});
        expect(answerDisplayText(q, answer("q3", "Happy"))).toBe("Happy");
    });

    test("multiple choice: labels joined with a comma", () => {
        const q = question("3", FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE, 3, {value: ["Rojo", "Verde", "Azul"], baseValue: ["Red", "Green", "Blue"]});
        expect(answerDisplayText(q, answer("q3", "Red", "Blue"))).toBe("Rojo, Azul");
    });

    test("rating, number and open text: the value", () => {
        expect(answerDisplayText(question("3", FEEDBACKAPPANSWERTYPE.RATING_NUMBER, 3), answer("q3", "9"))).toBe("9");
        expect(answerDisplayText(question("3", FEEDBACKAPPANSWERTYPE.NUMBER, 3), {key: "q3", value: [42] as any})).toBe("42");
        expect(answerDisplayText(question("3", FEEDBACKAPPANSWERTYPE.LONGTEXT, 3), answer("q3", "I liked it"))).toBe("I liked it");
    });

    test("no answer, or an empty one: undefined", () => {
        const q = question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3);
        expect(answerDisplayText(q, undefined)).toBeUndefined();
        expect(answerDisplayText(q, answer("q3", "  "))).toBeUndefined();
        expect(answerDisplayText(undefined, answer("q3", "x"))).toBeUndefined();
    });
});

describe("pipeQuestions", () => {
    const lookup = (ref: string) => (ref === "q3" ? "Happy" : undefined);

    test("pipes the title and the description, on a copy", () => {
        const q = question("4", FEEDBACKAPPANSWERTYPE.LONGTEXT, 4, {
            title: "You said you were {{q3}}, why?", assets: {subtitle: "Tell us about being {{q3|n/a}}", maxCharacters: 10},
        });
        const [shown] = pipeQuestions([q], lookup);
        expect(shown.title).toBe("You said you were Happy, why?");
        expect(shown.assets.subtitle).toBe("Tell us about being Happy");
        expect(shown.assets.maxCharacters).toBe(10);
        expect(q.title).toBe("You said you were {{q3}}, why?");
        expect(q.assets.subtitle).toBe("Tell us about being {{q3|n/a}}");
    });

    test("pipes every language of a multi-language title and description", () => {
        const q = question("4", FEEDBACKAPPANSWERTYPE.LONGTEXT, 4, {
            title: {en: "Why {{q3}}?", es: "¿Por qué {{q3}}?"} as any,
            assets: {subtitle: {en: "Because {{q9|so}}", es: "Porque {{q9|así}}"}},
        });
        const [shown] = pipeQuestions([q], lookup);
        expect(shown.title).toEqual({en: "Why Happy?", es: "¿Por qué Happy?"});
        expect(shown.assets.subtitle).toEqual({en: "Because so", es: "Porque así"});
        expect((q.title as any).en).toBe("Why {{q3}}?");
    });

    test("a question without tokens is returned unchanged", () => {
        const q = question("4", FEEDBACKAPPANSWERTYPE.TEXT, 4, {title: "Plain", assets: {subtitle: "Plain too"}});
        expect(pipeQuestions([q], lookup)[0]).toBe(q);
    });
});

describe("piping in a survey", () => {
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

    const setupForm = (pagesOf: NativeQuestion[][]): Form => {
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
        (form as any).formOptionsConfig = {...(form as any).formOptionsConfig, addButton: false};
        return form;
    };

    const labels = () => Array.from(document.querySelectorAll(".magicfeedback-label")).map((l) => l.textContent);

    test("the next page shows the earlier answer, as text, and the first page its fallback", async () => {
        const mood = question("3", FEEDBACKAPPANSWERTYPE.RADIO, 1, {value: ["Happy", "Sad <b>x</b>"]});
        const why = question("4", FEEDBACKAPPANSWERTYPE.LONGTEXT, 2, {title: "You said you were {{q3|unknown}}, why?"});
        const form = setupForm([[mood], [why]]);
        await (form as any).generateForm("open");
        expect(labels()).toEqual(["Q3"]);

        document.querySelector<HTMLInputElement>('input[name="q3"][value="Sad <b>x</b>"]')!.checked = true;
        await form.send();

        expect(labels()).toEqual(["You said you were Sad <b>x</b>, why?"]);
        expect(document.querySelector(".magicfeedback-questions b")).toBeNull();
        expect(why.title).toBe("You said you were {{q3|unknown}}, why?");
    });

    test("a token on the first page shows its fallback", async () => {
        const first = question("3", FEEDBACKAPPANSWERTYPE.TEXT, 1, {title: "Hi {{q1|there}}{{q2}}!"});
        const form = setupForm([[first]]);
        await (form as any).generateForm("open");
        expect(labels()).toEqual(["Hi there!"]);
    });
});
