import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, generateFormOptions, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import * as requestService from "../src/services/request.service";
import {AUTO_ADVANCE_DELAY_MS} from "../src/utils/autoAdvance";

/**
 * DD-1372: with `style.emailScoreSummary` on, a score link
 * (`?<ref>=N&autoadvance=true`) opens on "You have chosen N out of M" with a
 * button to change it. The score is stored on open, a change goes to the same
 * session, and "Next" goes on with the questions that follow the new score.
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

const shownRefs = () => Array.from(new Set(
    Array.from(document.querySelectorAll<HTMLInputElement>("#magicfeedback-questions-app-id .magicfeedback-input"))
        .map((input) => input.name)
        .filter(Boolean)
));
const afterDelay = () => new Promise((r) => setTimeout(r, AUTO_ADVANCE_DELAY_MS + 50));
const openWith = (search: string) => window.history.replaceState({}, "", `/${search}`);
const summary = () => document.querySelector(".magicfeedback-score-summary") as HTMLElement | null;
const scale = () => document.querySelector(".magicfeedback-rating-number") as HTMLElement;
const pick = (value: string) => {
    const input = document.querySelector(`input[name="q1"][value="${value}"]`) as HTMLInputElement;
    input.checked = true;
    input.dispatchEvent(new Event("change", {bubbles: true}));
};
const saved = () => sendSpy.mock.calls.map((call: any) => JSON.stringify(call));
let sendSpy: ReturnType<typeof jest.spyOn>;

describe("email score summary (DD-1372)", () => {
    let logSpy: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        document.body.innerHTML = '<div id="form-container"></div>';
        logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        sendSpy = jest.spyOn(requestService, "sendFeedback").mockResolvedValue("session-1" as never);
    });

    afterEach(() => {
        sendSpy.mockRestore();
        logSpy.mockRestore();
        openWith("");
    });

    test("a score link shows the summary instead of the scale and stores the score on open", async () => {
        openWith("?q1=3&autoadvance=true");
        const seen: any[] = [];
        const form = setupForm({emailScoreSummary: true}, {onLoadedEvent: (res: any) => seen.push(res)});
        await (form as any).generateForm("open");
        await afterDelay();

        expect(summary()!.textContent).toContain("You have chosen 3 out of 5.");
        expect(summary()!.style.display).toBe("");
        expect(scale().style.display).toBe("none");
        expect(shownRefs()).toEqual(["q1"]);
        expect(seen[0]).toMatchObject({loading: false, autoAdvancing: false});
        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect(saved()[0]).toContain('"key":"q1","value":["3"]');
    });

    test("changing the score updates the same session and stays on the page", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupForm({emailScoreSummary: true});
        await (form as any).generateForm("open");
        await afterDelay();

        (document.querySelector(".magicfeedback-score-change") as HTMLButtonElement).click();
        expect(scale().style.display).toBe("");
        expect(summary()!.style.display).toBe("none");

        pick("5");
        await afterDelay();

        expect(summary()!.textContent).toContain("You have chosen 5 out of 5.");
        expect(scale().style.display).toBe("none");
        expect(shownRefs()).toEqual(["q1"]);
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(saved()[1]).toContain('"key":"q1","value":["5"]');
        expect(sendSpy.mock.calls[1][1]).toMatchObject({sessionId: "session-1"});
    });

    test("picking the same number again sends nothing new", async () => {
        openWith("?q1=3&autoadvance=true");
        await (setupForm({emailScoreSummary: true}) as any).generateForm("open");
        await afterDelay();

        (document.querySelector(".magicfeedback-score-change") as HTMLButtonElement).click();
        pick("3");
        await afterDelay();

        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect(scale().style.display).toBe("none");
    });

    test("Next goes on with the new score, in the same session", async () => {
        openWith("?q1=3&autoadvance=true");
        const form = setupForm({emailScoreSummary: true});
        await (form as any).generateForm("open");
        await afterDelay();
        (document.querySelector(".magicfeedback-score-change") as HTMLButtonElement).click();
        pick("4");
        await afterDelay();

        await form.send();

        expect(shownRefs()).toEqual(["q2"]);
        expect(saved()[saved().length - 1]).toContain('"key":"q1","value":["4"]');
        expect(sendSpy.mock.calls[sendSpy.mock.calls.length - 1][1]).toMatchObject({sessionId: "session-1"});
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
