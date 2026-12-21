import {afterEach, beforeEach, describe, expect, test} from "@jest/globals";
import {renderChoice} from "../src/render/renderChoice";
import {normalizeForSearch} from "../src/render/renderChoiceDropdown";
import {scrapeInputs} from "../src/services/answerScrape";
import {NativeQuestion} from "../src/models/types";

const COUNTRIES = ["United Kingdom", "Germany", "España", "Algeria", "Nigeria", "France"];

const setWindowWidth = (width: number) =>
    Object.defineProperty(window, "innerWidth", {configurable: true, writable: true, value: width});

function render(assets: Record<string, any> = {}, extra: Partial<NativeQuestion> = {}, ctx: Record<string, any> = {}) {
    const question = {
        id: "q1", ref: "countries", type: "MULTIPLECHOICE", title: "Countries",
        value: [...COUNTRIES], assets: {display: "dropdown", ...assets}, ...extra,
    } as unknown as NativeQuestion;
    const {element} = renderChoice({question, language: "en", urlParamValue: null, randomPosition: false, ...ctx} as any);
    const form = document.createElement("form");
    form.appendChild(element);
    document.body.appendChild(form);
    const search = element.querySelector<HTMLInputElement>(".magicfeedback-multiselect-field .magicfeedback-multiselect-search")!;
    const key = (k: string, target: HTMLElement = search) =>
        target.dispatchEvent(new KeyboardEvent("keydown", {key: k, bubbles: true, cancelable: true}));
    const type = (text: string, target: HTMLInputElement = search) => {
        target.value = text;
        target.dispatchEvent(new Event("input", {bubbles: true}));
    };
    const rows = () => Array.from(element.querySelectorAll<HTMLElement>(".magicfeedback-multiselect-option"));
    const labels = () => rows().map((r) => r.textContent);
    const click = (label: string) => rows().find((r) => r.textContent === label)!.click();
    const chips = () => Array.from(element.querySelectorAll(".magicfeedback-multiselect-chip")).map((c) => c.textContent);
    const answer = () => scrapeInputs(form).filter((a) => a.key === "countries").map((a) => a.value[0]);
    return {element, form, search, key, type, rows, labels, click, chips, answer};
}

describe("multiple choice as a searchable dropdown", () => {
    beforeEach(() => { setWindowWidth(1280); });
    afterEach(() => { document.body.innerHTML = ""; });

    test("without assets.display it stays the checkbox list", () => {
        const question = {id: "q", ref: "q", type: "MULTIPLECHOICE", title: "", value: ["a", "b"], assets: {}} as unknown as NativeQuestion;
        const {element} = renderChoice({question, language: "en", urlParamValue: null} as any);
        expect(element.querySelector(".magicfeedback-multiselect")).toBeNull();
        expect(element.querySelectorAll(".magicfeedback-checkbox-container")).toHaveLength(2);
    });

    test("keeps one hidden checkbox per option, so the answer is the same as the checkbox list", () => {
        const d = render();
        const boxes = d.element.querySelectorAll<HTMLInputElement>("input[type=checkbox].magicfeedback-input");
        expect(boxes).toHaveLength(COUNTRIES.length);
        expect(Array.from(boxes).every((b) => b.name === "countries")).toBe(true);
        // The search box is never part of the answer.
        expect(d.search.classList.contains("magicfeedback-input")).toBe(false);

        d.search.focus();
        d.click("Germany");
        d.click("France");
        expect(d.answer()).toEqual(["Germany", "France"]);
        expect(d.chips()).toEqual(["Germany", "France"]);
    });

    test("search ignores case and accents and marks the match", () => {
        const d = render();
        d.type("ESPANA");
        expect(d.labels()).toEqual(["España"]);
        d.type("ger");
        expect(d.labels()).toEqual(["Germany", "Algeria", "Nigeria"]);
        expect(d.rows()[0].querySelector("mark")!.textContent).toBe("Ger");
        d.type("zzz");
        expect(d.rows()).toHaveLength(0);
        expect(d.element.querySelector(".magicfeedback-multiselect-empty")!.textContent).toBe("No matches");
        expect(normalizeForSearch("Ñandú")).toBe("nandu");
    });

    test("keyboard: arrows move, Enter ticks, Backspace removes the last chip, Esc closes", () => {
        const d = render();
        d.search.focus();
        expect(d.element.classList.contains("is-open")).toBe(true);
        d.key("ArrowDown");
        const enter = new KeyboardEvent("keydown", {key: "Enter", bubbles: true, cancelable: true});
        d.search.dispatchEvent(enter);
        // Enter never sends the page from inside the dropdown.
        expect(enter.defaultPrevented).toBe(true);
        expect(d.answer()).toEqual(["Germany"]);
        d.key(" ");
        expect(d.answer()).toEqual([]);
        d.key(" ");
        d.key("ArrowUp");
        d.key("Enter");
        expect(d.chips()).toEqual(["United Kingdom", "Germany"]);
        expect(d.search.getAttribute("aria-activedescendant")).toMatch(/-o0$/);
        d.key("Backspace");
        expect(d.chips()).toEqual(["United Kingdom"]);
        d.key("Escape");
        expect(d.element.classList.contains("is-open")).toBe(false);
        expect(d.search.getAttribute("aria-expanded")).toBe("false");
    });

    test("an exclusive answer clears the rest, and picking another clears it", () => {
        const d = render({exclusiveAnswers: ["None of these"]});
        d.search.focus();
        d.click("Germany");
        d.click("France");
        d.click("None of these");
        expect(d.answer()).toEqual(["None of these"]);
        d.click("Germany");
        expect(d.answer()).toEqual(["Germany"]);
    });

    test("max answers greys out the rest and says why", () => {
        const d = render({maxOptions: "2"});
        d.search.focus();
        d.click("Germany");
        d.click("France");
        d.click("España");
        expect(d.answer()).toEqual(["Germany", "France"]);
        expect(d.rows().find((r) => r.textContent === "España")!.classList.contains("is-disabled")).toBe(true);
        const limit = d.element.querySelector<HTMLElement>(".magicfeedback-multiselect-limit")!;
        expect(limit.hidden).toBe(false);
        expect(limit.textContent).toBe("You can pick up to 2");
        d.click("France");
        expect(limit.hidden).toBe(true);
    });

    test("'Other' shows its text field while ticked", () => {
        const d = render({extraOption: true, extraOptionText: "Other"});
        const extra = d.element.querySelector<HTMLInputElement>("#extra-option-countries")!;
        expect(extra.style.display).toBe("none");
        d.search.focus();
        d.click("Other");
        expect(extra.style.display).toBe("block");
        expect(extra.name).toBe("extra-option-countries");
    });

    test("a URL prefill or default value starts ticked", () => {
        const d = render({}, {defaultValue: "France"} as any, {urlParamValue: "Germany"});
        expect(d.chips()).toEqual(["Germany", "France"]);
    });

    test("translated copy follows the survey language", () => {
        const question = {id: "q", ref: "q", type: "MULTIPLECHOICE", title: "", value: ["a"], assets: {display: "dropdown"}} as unknown as NativeQuestion;
        const {element} = renderChoice({question, language: "ca", urlParamValue: null} as any);
        expect(element.querySelector<HTMLInputElement>(".magicfeedback-multiselect-search")!.placeholder).toBe("Cerca...");
        expect(element.querySelector(".magicfeedback-multiselect-count")!.textContent).toBe("0 seleccionades");
    });

    test("a custom search placeholder wins", () => {
        const d = render({searchPlaceholder: "Search countries…"});
        expect(d.search.placeholder).toBe("Search countries…");
    });

    test("on a phone the list opens as a sheet with its own search box", () => {
        setWindowWidth(375);
        const d = render();
        d.element.querySelector<HTMLElement>(".magicfeedback-multiselect-field")!.click();
        expect(d.element.classList.contains("is-sheet")).toBe(true);
        const sheetSearch = d.element.querySelector<HTMLInputElement>(".magicfeedback-multiselect-sheet-search input")!;
        expect(document.activeElement).toBe(sheetSearch);
        d.type("fra", sheetSearch);
        expect(d.labels()).toEqual(["France"]);
        d.click("France");
        d.element.querySelector<HTMLButtonElement>(".magicfeedback-multiselect-done")!.click();
        expect(d.element.classList.contains("is-sheet")).toBe(false);
        expect(d.chips()).toEqual(["France"]);
    });

    test("every button is a plain button with an icon, so it never submits the form", () => {
        const d = render();
        d.search.focus();
        d.click("France");
        const buttons = Array.from(d.element.querySelectorAll("button"));
        expect(buttons.length).toBeGreaterThan(0);
        buttons.forEach((b) => {
            expect(b.type).toBe("button");
            expect(b.querySelector("svg")).not.toBeNull();
        });
    });
});
