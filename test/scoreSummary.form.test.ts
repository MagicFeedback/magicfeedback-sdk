import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, generateFormOptions, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import * as requestService from "../src/services/request.service";
import {AUTO_ADVANCE_DELAY_MS} from "../src/utils/autoAdvance";
import {ConditionType, OperatorType, PageRoute, TransitionType} from "../src/models/pageRoute";

/**
 * DD-1372: with `style.emailScoreSummary` on, a score link
 * (`?<ref>=N&autoadvance=true`) skips the rating page as before, and the next
 * page opens with "You have chosen [N] out of M." and a drop down. A new pick
 * is saved at once on the same session. DD-1426: the next page follows the new
 * score (a low page for 1..3, a high page for 4 and 5).
 */

const question = (id: string, type: FEEDBACKAPPANSWERTYPE, position: number, assets: any = {}): NativeQuestion => ({
    id, title: `Q${id}`, type, questionType: {conf: null} as any, ref: `q${id}`, require: false,
    external_id: "", value: [], defaultValue: "",
    appId: "app-id", followup: false, position, assets, refMetric: "", integrationId: "integration-1",
    integrationPageId: `page-${position}`, generatedAt: null, updatedAt: null, status: "ACTIVE", followupQuestion: [],
});

const setupForm = (style: Record<string, any>, options: generateFormOptions = {}): Form => {
    const score = question("1", FEEDBACKAPPANSWERTYPE.RATING_NUMBER, 1, {min: 1, max: 5});
    const text = question("2", FEEDBACKAPPANSWERTYPE.TEXT, 2);
    const pages = [
        new Page("page-1", 1, "integration-1", [score], []),
        new Page("page-2", 2, "integration-1", [text], []),
    ];
    const form = new Form(new Config(), "app-id", "public-key");
    (form as any).config.set("url", "https://api.test");
    (form as any).formData = new FormData(
        "form-1", "Test Form", "", "MAGICFORM", "MAGICFORM", "ACTIVE", new Date(), new Date(), null,
        "company-1", "product-1", {customIcons: false, id: "product-1"}, "user-1", {}, {},
        [score, text], ["en"], style, pages,
    );
    (form as any).selector = "form-container";
    (form as any).formOptionsConfig = {...(form as any).formOptionsConfig, addButton: false, ...options};
    return form;
};

// DD-1426: page-1 score 1..5; "low" page (q2 + shared q4) for 1..3, "high" page (q3 + shared q4) otherwise.
const setupRouted = (style: Record<string, any>): Form => {
    const score = question("1", FEEDBACKAPPANSWERTYPE.RATING_NUMBER, 1, {min: 1, max: 5});
    const low = question("2", FEEDBACKAPPANSWERTYPE.TEXT, 2);
    const high = question("3", FEEDBACKAPPANSWERTYPE.TEXT, 3);
    const shared = question("4", FEEDBACKAPPANSWERTYPE.TEXT, 4);
    const routes = [
        new PageRoute("r-low", "q1", OperatorType.LESSEQUAL, ["3"], TransitionType.PAGE, "page-2", "page-1"),
        new PageRoute("r-high", "q1", OperatorType.GREATER, ["3"], TransitionType.PAGE, "page-3", "page-1"),
        new PageRoute("r-other", "q1", OperatorType.DEFAULT, [], TransitionType.PAGE, "page-3", "page-1", ConditionType.DIRECT),
    ];
    const pages = [
        new Page("page-1", 1, "integration-1", [score], routes),
        new Page("page-2", 2, "integration-1", [low, shared], []),
        new Page("page-3", 3, "integration-1", [high, shared], []),
    ];
    const form = new Form(new Config(), "app-id", "public-key");
    (form as any).config.set("url", "https://api.test");
    (form as any).formData = new FormData(
        "form-1", "Test Form", "", "MAGICFORM", "MAGICFORM", "ACTIVE", new Date(), new Date(), null,
        "company-1", "product-1", {customIcons: false, id: "product-1"}, "user-1", {}, {},
        [score, low, high, shared], ["en"], style, pages,
    );
    (form as any).selector = "form-container";
    (form as any).formOptionsConfig = {...(form as any).formOptionsConfig, addButton: false};
    return form;
};

const shownRefs = () => Array.from(new Set(
    Array.from(document.querySelectorAll<HTMLInputElement>("#magicfeedback-questions-app-id .magicfeedback-input"))
        .map((input) => input.name)
        .filter(Boolean)
));
const afterDelay = () => new Promise((r) => setTimeout(r, AUTO_ADVANCE_DELAY_MS + 50));
const openWith = (search: string) => window.history.replaceState({}, "", `/${search}`);
const summary = () => document.querySelector(".magicfeedback-score-summary") as HTMLElement | null;
const change = () => document.querySelector(".magicfeedback-score-change") as HTMLButtonElement;
const list = () => document.querySelector(".magicfeedback-score-options") as HTMLElement;
const option = (value: string) => document.querySelector(`.magicfeedback-score-option[data-value="${value}"]`) as HTMLElement;
const choose = async (value: string) => {
    change().click();
    option(value).click();
    await new Promise((r) => setTimeout(r, 20));
};
// Bodies as they were sent (the form reuses its feedback object afterwards).
let bodies: any[] = [];
const saved = () => bodies.map((body) => JSON.stringify(body));
let sendSpy: ReturnType<typeof jest.spyOn>;

describe("email score drop down (DD-1372)", () => {
    let logSpy: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        document.body.innerHTML = '<div id="form-container"></div>';
        logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        bodies = [];
        sendSpy = jest.spyOn(requestService, "sendFeedback").mockImplementation((async (_url: string, body: any) => {
            bodies.push(JSON.parse(JSON.stringify(body)));
            return "session-1";
        }) as any);
    });

    afterEach(() => {
        sendSpy.mockRestore();
        logSpy.mockRestore();
        openWith("");
    });

    test("the score link skips the rating page and the next page shows the score with a drop down", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        expect(shownRefs()).toEqual(["q2"]);
        expect(summary()!.textContent).toContain("Your rating:3 out of 5");
        expect(summary()!.textContent).toContain("Change answer");
        expect(list().hidden).toBe(true);
        change().click();
        expect(list().hidden).toBe(false);
        expect(change().getAttribute("aria-expanded")).toBe("true");
        expect(Array.from(list().querySelectorAll("[role=option]")).map((o) => (o as HTMLElement).dataset.value))
            .toEqual(["1", "2", "3", "4", "5"]);
        expect(option("3").getAttribute("aria-selected")).toBe("true");
        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect(saved()[0]).toContain('"key":"q1","value":["3"]');
    });

    test("a new pick is saved at once on the same session and the page stays", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        await choose("5");

        expect(list().hidden).toBe(true);
        expect(summary()!.textContent).toContain("5 out of 5");
        expect(option("5").getAttribute("aria-selected")).toBe("true");
        expect(shownRefs()).toEqual(["q2"]);
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(bodies[1]).toMatchObject({sessionId: "session-1", completed: false});
        expect(bodies[1].feedback.answers).toEqual([{key: "q1", value: ["5"]}]);
    });

    test("the same number again sends nothing", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        await choose("3");

        expect(sendSpy).toHaveBeenCalledTimes(1);
    });

    test("Next sends the page's own answer on the same session", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupForm({emailScoreSummary: true});
        await (form as any).generateForm("open");
        await afterDelay();
        await choose("4");

        (document.querySelector('input[name="q2"]') as HTMLInputElement).value = "because";
        await form.send();

        expect(bodies[2]).toMatchObject({sessionId: "session-1"});
        expect(bodies[2].feedback.answers).toEqual([{key: "q2", value: ["because"]}]);
    });

    test("Back shows the rating page with the new score", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupForm({emailScoreSummary: true});
        await (form as any).generateForm("open");
        await afterDelay();
        await choose("4");

        await form.back();

        const checked = document.querySelector('input[name="q1"]:checked') as HTMLInputElement;
        expect(checked.value).toBe("4");
    });

    test("keyboard: arrows move, Enter picks, Escape closes", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        change().click();
        expect(document.activeElement).toBe(option("3"));
        list().dispatchEvent(new KeyboardEvent("keydown", {key: "ArrowDown", bubbles: true}));
        expect(document.activeElement).toBe(option("4"));
        list().dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", bubbles: true}));
        await new Promise((r) => setTimeout(r, 20));
        expect(summary()!.textContent).toContain("4 out of 5");
        expect(document.activeElement).toBe(change());

        change().click();
        list().dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
        expect(list().hidden).toBe(true);
        expect(sendSpy).toHaveBeenCalledTimes(2);
    });

    test("the end labels of the scale show next to the lowest and highest number", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupForm({emailScoreSummary: true});
        const q1 = (form as any).formData.questions[0];
        q1.assets = {...q1.assets, minPlaceholder: "Very unhappy", maxPlaceholder: "Very happy"};
        await (form as any).generateForm("open");
        await afterDelay();

        expect(option("1").textContent).toContain("Very unhappy");
        expect(option("5").textContent).toContain("Very happy");
        expect(option("3").textContent).toBe("3");
    });

    test("a click outside closes the list without a change", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        change().click();
        document.body.dispatchEvent(new Event("pointerdown", {bubbles: true}));
        expect(list().hidden).toBe(true);
        expect(sendSpy).toHaveBeenCalledTimes(1);
    });

    test("DD-1426: a new score that routes elsewhere swaps the page, on the same session", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupRouted({emailScoreSummary: true});
        await (form as any).generateForm("open");
        await afterDelay();
        expect(shownRefs()).toEqual(["q2", "q4"]);

        await choose("5");

        expect(shownRefs()).toEqual(["q3", "q4"]);
        expect(summary()!.textContent).toContain("5 out of 5");
        expect(document.querySelectorAll(".magicfeedback-score-summary").length).toBe(1);
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(bodies[1]).toMatchObject({sessionId: "session-1", completed: false});
        expect(bodies[1].feedback.answers).toEqual([{key: "q1", value: ["5"]}]);
        expect((form as any).history.size()).toBe(2);

        await form.back();
        expect((document.querySelector('input[name="q1"]:checked') as HTMLInputElement).value).toBe("5");
    });

    test("DD-1426: 5 and then back to 2 shows the low page again", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupRouted({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        await choose("5");
        expect(shownRefs()).toEqual(["q3", "q4"]);
        await choose("2");

        expect(shownRefs()).toEqual(["q2", "q4"]);
        expect(summary()!.textContent).toContain("2 out of 5");
    });

    test("DD-1426: an answer to a question both pages share is kept", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupRouted({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();
        (document.querySelector('input[name="q2"]') as HTMLInputElement).value = "only low";
        (document.querySelector('input[name="q4"]') as HTMLInputElement).value = "shared text";

        await choose("5");

        expect(shownRefs()).toEqual(["q3", "q4"]);
        expect((document.querySelector('input[name="q4"]') as HTMLInputElement).value).toBe("shared text");
    });

    test("DD-1426: a new score that routes to the same page leaves the page as it is", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupRouted({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();
        const typed = document.querySelector('input[name="q2"]') as HTMLInputElement;
        typed.value = "keep me";

        await choose("1");

        expect(document.querySelector('input[name="q2"]')).toBe(typed);
        expect(typed.value).toBe("keep me");
        expect(summary()!.textContent).toContain("1 out of 5");
    });

    test("setting off: the score link is sent on its own, as before", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({}) as any).generateForm("open");
        await afterDelay();

        expect(summary()).toBeNull();
        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect(shownRefs()).toEqual(["q2"]);
    });

    test("setting on but no score in the link: the scale is shown as usual", async () => {
        openWith("");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        expect(summary()).toBeNull();
        expect(sendSpy).not.toHaveBeenCalled();
        expect(shownRefs()).toEqual(["q1"]);
    });
});
