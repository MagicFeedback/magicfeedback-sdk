import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, generateFormOptions, NativeQuestion} from "../src/models/types";
import {Form} from "../src/models/form";
import {Config} from "../src/models/config";
import {FormData} from "../src/models/formData";
import {Page} from "../src/models/page";
import * as requestService from "../src/services/request.service";
import {AUTO_ADVANCE_DELAY_MS} from "../src/utils/autoAdvance";

/** DD-1097: "Save for later" and coming back to a saved survey. */

const question = (id: string, type: FEEDBACKAPPANSWERTYPE, position: number, require = false, page = position): NativeQuestion => ({
    id, title: `Q${id}`, type, questionType: {conf: null} as any, ref: `q${id}`, require,
    external_id: "", value: [FEEDBACKAPPANSWERTYPE.RADIO, FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE].includes(type) ? ["a", "b"] : [],
    defaultValue: "", appId: "app-id", followup: false, position, assets: {}, refMetric: "", integrationId: "integration-1",
    integrationPageId: `page-${page}`, generatedAt: null, updatedAt: null, status: "ACTIVE", followupQuestion: [],
});

const q1 = question("1", FEEDBACKAPPANSWERTYPE.RADIO, 1, true);
const q2 = question("2", FEEDBACKAPPANSWERTYPE.TEXT, 2);
const q3 = question("3", FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE, 3, true);
const q4 = question("4", FEEDBACKAPPANSWERTYPE.TEXT, 4);

const setupForm = (options: generateFormOptions = {saveForLater: true}, style: any = {saveForLater: true}, publicKey = "public-key"): Form => {
    const pagesOf = [[q1], [q2], [q3], [q4]];
    const pages = pagesOf.map((qs, i) => new Page(`page-${i + 1}`, i + 1, "integration-1", qs, []));
    const form = new Form(new Config(), "app-id", publicKey);
    (form as any).config.set("url", "https://api.test/");
    (form as any).formData = new FormData(
        "form-1", "Test Form", "", "MAGICSURVEY", "MAGICSURVEY", "ACTIVE", new Date(), new Date(), null,
        "company-1", "product-1", {customIcons: false, id: "product-1"}, "user-1", {}, {},
        pagesOf.flat(), ["en"], style, pages,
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
const input = (name: string, value?: string) => Array.from(
    document.querySelectorAll<HTMLInputElement>("#magicfeedback-questions-app-id .magicfeedback-input"))
    .find((i) => i.name === name && (value === undefined || i.value === value))!;
const openWith = (search: string) => window.history.replaceState({}, "", `/survey/k/app-id${search}`);

describe("save for later", () => {
    let sendSpy: ReturnType<typeof jest.spyOn>;
    let savedSpy: ReturnType<typeof jest.spyOn>;
    let logSpy: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        document.body.innerHTML = '<div id="form-container"></div>';
        localStorage.clear();
        logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        sendSpy = jest.spyOn(requestService, "sendFeedback").mockResolvedValue("session-1" as never);
        savedSpy = jest.spyOn(requestService, "getSavedSession").mockResolvedValue(null as never);
    });

    afterEach(() => {
        sendSpy.mockRestore();
        savedSpy.mockRestore();
        logSpy.mockRestore();
        openWith("");
    });

    test("is on only when the host asks for it and the survey has it on", () => {
        expect(setupForm().saveForLaterOn()).toBe(true);
        expect(setupForm({}).saveForLaterOn()).toBe(false);
        expect(setupForm({saveForLater: true}, {}).saveForLaterOn()).toBe(false);
    });

    test("saves the page with a required question empty and gives a resume link", async () => {
        openWith("?project=X");
        const form = setupForm();
        await (form as any).generateForm("open");

        const result = await form.saveForLater();

        expect(sendSpy).toHaveBeenCalledTimes(1);
        expect((sendSpy.mock.calls[0][1] as any).completed).toBe(false);
        expect(result).toMatchObject({sessionId: "session-1", answered: 0, total: 4});
        expect(result.resumeUrl).toContain("project=X");
        expect(result.resumeUrl).toContain("resume=session-1");
        expect(JSON.parse(localStorage.getItem("magicfeedback-resume-app-id")!).sessionId).toBe("session-1");
        // The page stays where it was.
        expect(shownRefs()).toEqual(["q1"]);
    });

    test("counts the answers of the earlier pages and of the page on screen", async () => {
        const form = setupForm();
        await (form as any).generateForm("open");
        input("q1", "b").click();
        await form.send();
        expect(shownRefs()).toEqual(["q2"]);
        input("q2").value = "hello";

        const result = await form.saveForLater();
        expect(result.answered).toBe(2);
        const lastBody = sendSpy.mock.calls[sendSpy.mock.calls.length - 1][1] as any;
        expect(lastBody.sessionId).toBe("session-1");
        expect(JSON.stringify(lastBody.feedback.answers)).toContain('"key":"q2","value":["hello"]');
    });

    test("reopens on the first page left to answer, earlier answers filled in, Back works", async () => {
        openWith("?resume=session-9");
        savedSpy.mockResolvedValue({
            resumable: true, sessionId: "session-9",
            answers: [{key: "q1", value: ["b"]}, {key: "q2", value: ["hello"]}],
        } as never);
        const loaded: any[] = [];
        const form = setupForm({saveForLater: true, onLoadedEvent: (r: any) => loaded.push(r)});
        await (form as any).loadSavedSession();
        await (form as any).generateForm("open");

        expect(savedSpy.mock.calls[0][1]).toMatchObject({sessionId: "session-9", integration: "app-id", publicKey: "public-key"});
        expect(shownRefs()).toEqual(["q3"]);
        expect(loaded[0].resumed).toEqual({sessionId: "session-9", answered: 2, total: 4, questionNumber: 3});
        expect(loaded[0].progress).toBe(2);

        await new Promise((r) => setTimeout(r, AUTO_ADVANCE_DELAY_MS + 50));
        expect(sendSpy).not.toHaveBeenCalled();

        await form.back();
        expect(input("q2").value).toBe("hello");
        await form.back();
        expect(input("q1", "b").checked).toBe(true);

        // Sent again to the same session.
        await form.send();
        expect((sendSpy.mock.calls[0][1] as any).sessionId).toBe("session-9");
    });

    test("stops on a page whose required question is still empty", async () => {
        savedSpy.mockResolvedValue({
            resumable: true, sessionId: "session-9",
            answers: [{key: "q2", value: ["hello"]}, {key: "q4", value: ["later"]}],
        } as never);
        localStorage.setItem("magicfeedback-resume-app-id", JSON.stringify({sessionId: "session-9"}));
        const form = setupForm();
        await (form as any).loadSavedSession();
        await (form as any).generateForm("open");

        expect(shownRefs()).toEqual(["q1"]);
    });

    test("stops at the first page with no saved answer; later saved answers fill in on Next", async () => {
        // q2 left blank (optional), q4 answered before going back: a stale key further on.
        savedSpy.mockResolvedValue({
            resumable: true, sessionId: "session-9",
            answers: [{key: "q1", value: ["a"]}, {key: "q4", value: ["later"]}],
        } as never);
        localStorage.setItem("magicfeedback-resume-app-id", JSON.stringify({sessionId: "session-9"}));
        const loaded: any[] = [];
        const form = setupForm({saveForLater: true, onLoadedEvent: (r: any) => loaded.push(r)});
        await (form as any).loadSavedSession();
        await (form as any).generateForm("open");
        expect(shownRefs()).toEqual(["q2"]);
        // q4 is past the page it reopened on: not counted yet.
        expect(loaded[0].resumed).toMatchObject({answered: 1, questionNumber: loaded[0].progress + 1});

        await form.send();
        expect(shownRefs()).toEqual(["q3"]);
        input("q3", "a").click();
        await form.send();
        expect(shownRefs()).toEqual(["q4"]);
        expect(input("q4").value).toBe("later");
    });

    test("a campaign link asks by campaign session without a session id", async () => {
        const form = setupForm({saveForLater: true}, {saveForLater: true}, "");
        await (form as any).loadSavedSession();
        expect(savedSpy.mock.calls[0][1]).toEqual({sessionId: undefined, campaignSession: "app-id"});
    });

    test("nothing to resume forgets the kept session and starts fresh", async () => {
        localStorage.setItem("magicfeedback-resume-app-id", JSON.stringify({sessionId: "old"}));
        const form = setupForm();
        await (form as any).loadSavedSession();
        await (form as any).generateForm("open");

        expect(localStorage.getItem("magicfeedback-resume-app-id")).toBeNull();
        expect(shownRefs()).toEqual(["q1"]);
    });
});
