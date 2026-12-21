import {describe, expect, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeQuestion} from "../src/models/types";
import {addSliderOptionalMarker, renderSlider, sliderMiddle, sliderScale} from "../src/render/renderSlider";
import {renderQuestions} from "../src/services/questions.service";
import {t} from "../src/services/i18n";

const question = (assets: Record<string, any> = {}, require = false) => ({
    id: "q-slider",
    title: "How likely are you to recommend us?",
    type: FEEDBACKAPPANSWERTYPE.SLIDER,
    ref: "q_slider",
    require,
    assets,
} as unknown as NativeQuestion);

const render = (assets: Record<string, any> = {}, language = "en", require = false) => renderSlider({
    question: question(assets, require),
    format: "standard",
    language,
    url: "",
    isPhone: false,
    urlParamValue: null,
    maxCharacters: 0,
    randomPosition: false,
    direction: "row",
    order: "ltr",
}).element;

const TRACK_WIDTH = 200;

/** The handle, with the track mocked to TRACK_WIDTH px starting at x = 0. */
const parts = (element: HTMLElement) => {
    const rail = element.querySelector<HTMLElement>(".magicfeedback-slider-rail")!;
    rail.getBoundingClientRect = () => ({left: 0, width: TRACK_WIDTH, top: 0, height: 6, right: TRACK_WIDTH, bottom: 6, x: 0, y: 0, toJSON: () => ({})} as DOMRect);
    return {
        rail,
        thumb: element.querySelector<HTMLElement>(".magicfeedback-slider-thumb")!,
        answer: element.querySelector<HTMLInputElement>(".magicfeedback-slider-input")!,
        hint: element.querySelector<HTMLElement>(".magicfeedback-slider-hint")!,
        clear: element.querySelector<HTMLButtonElement>(".magicfeedback-slider-clear")!,
    };
};

const pointer = (target: HTMLElement, type: string, clientX = 0) =>
    target.dispatchEvent(new MouseEvent(type, {clientX, bubbles: true, cancelable: true}));

const key = (target: HTMLElement, name: string) =>
    target.dispatchEvent(new KeyboardEvent("keydown", {key: name, bubbles: true, cancelable: true}));

/** Drags the handle from its place to clientX: a press, then a move past the threshold. */
const drag = (thumb: HTMLElement, toX: number) => {
    pointer(thumb, "pointerdown", 0);
    pointer(thumb, "pointermove", toX);
    pointer(thumb, "pointerup", toX);
};

describe("renderSlider", () => {
    test("renders a role=slider handle with the scale bounds and an untouched answer", () => {
        const element = render({min: 0, max: 100, step: 10});
        const {thumb, answer, hint} = parts(element);

        expect(thumb.getAttribute("role")).toBe("slider");
        expect(thumb.getAttribute("aria-valuemin")).toBe("0");
        expect(thumb.getAttribute("aria-valuemax")).toBe("100");
        expect(thumb.getAttribute("aria-valuetext")).toBe("No answer yet");
        expect(answer.name).toBe("q_slider");
        expect(answer.value).toBe("");
        expect(element.classList.contains("magicfeedback-slider-untouched")).toBe(true);
        expect(hint.textContent).toBe("Drag the handle or use the arrow keys, or skip this question.");
    });

    test("a required slider asks for an answer in the hint, with no skip wording", () => {
        const {hint} = parts(render({}, "en", true));

        expect(hint.textContent).toBe("Drag the handle or use the arrow keys to answer.");
    });

    test("assets.startValue starts the handle there and counts as an answer", () => {
        const element = render({min: 0, max: 100, step: 10, startValue: 70});
        const {thumb, answer} = parts(element);

        expect(answer.value).toBe("70");
        expect(thumb.getAttribute("aria-valuenow")).toBe("70");
        expect(thumb.getAttribute("aria-valuetext")).toBe("70 of 100");
        expect(element.querySelector(".magicfeedback-slider-bubble")!.textContent).toBe("70");
    });

    test("a startValue that is off the step or out of range is ignored", () => {
        expect(parts(render({min: 0, max: 100, step: 10, startValue: 33})).answer.value).toBe("");
        expect(parts(render({min: 0, max: 100, step: 10, startValue: 110})).answer.value).toBe("");
    });

    test("a tap on the track does nothing: only the handle can be dragged", () => {
        const element = render({min: 0, max: 100, step: 1});
        const {rail, answer} = parts(element);

        pointer(rail, "pointerdown", 150);
        pointer(rail, "pointermove", 160);
        pointer(rail, "pointerup", 160);
        pointer(element.querySelector(".magicfeedback-slider-area")!, "pointerdown", 150);

        expect(answer.value).toBe("");
    });

    test("a tap on the handle without moving does nothing", () => {
        const {thumb, answer} = parts(render({min: 0, max: 100, step: 1}));

        pointer(thumb, "pointerdown", 100);
        pointer(thumb, "pointerup", 100);

        expect(answer.value).toBe("");
    });

    test("dragging the handle sets the value, snapped to the step, after a real move", () => {
        const element = render({min: 0, max: 100, step: 10});
        const {thumb, answer} = parts(element);

        // under the 4px threshold: still no answer
        pointer(thumb, "pointerdown", 100);
        pointer(thumb, "pointermove", 102);
        expect(answer.value).toBe("");

        // 105px of a 200px track is 52.5, which snaps to 50
        pointer(thumb, "pointermove", 105);
        expect(answer.value).toBe("50");
        expect(thumb.getAttribute("aria-valuetext")).toBe("50 of 100");

        // after the release the handle no longer follows the pointer
        pointer(thumb, "pointerup", 105);
        pointer(thumb, "pointermove", 180);
        expect(answer.value).toBe("50");
    });

    test("the drag clamps to the scale ends", () => {
        const {thumb, answer} = parts(render({min: 0, max: 100, step: 10}));

        drag(thumb, 900);
        expect(answer.value).toBe("100");

        drag(thumb, -900);
        expect(answer.value).toBe("0");
    });

    test("from untouched, an arrow or page key puts the handle in the middle", () => {
        const middle = (assets: Record<string, any>, name: string) => {
            const {thumb, answer} = parts(render(assets));
            key(thumb, name);
            return answer.value;
        };

        expect(middle({min: 0, max: 100, step: 10}, "ArrowRight")).toBe("50");
        expect(middle({min: 0, max: 100, step: 10}, "PageUp")).toBe("50");
        expect(middle({min: 0, max: 10, step: 1}, "ArrowLeft")).toBe("5");
    });

    test("Home and End jump to the ends, also from untouched", () => {
        const {thumb, answer} = parts(render({min: 0, max: 100, step: 10}));

        key(thumb, "End");
        expect(answer.value).toBe("100");
        key(thumb, "Home");
        expect(answer.value).toBe("0");
    });

    test("arrows move one step, page keys about a tenth of the range", () => {
        const {thumb, answer} = parts(render({min: 0, max: 100, step: 10, startValue: 50}));

        key(thumb, "ArrowRight");
        expect(answer.value).toBe("60");
        key(thumb, "ArrowDown");
        expect(answer.value).toBe("50");
        key(thumb, "PageUp");
        expect(answer.value).toBe("60");
        key(thumb, "PageDown");
        key(thumb, "PageDown");
        expect(answer.value).toBe("40");
    });

    test("the handle stops at the ends", () => {
        const {thumb, answer} = parts(render({min: 0, max: 10, step: 1, startValue: 10}));

        key(thumb, "ArrowUp");
        expect(answer.value).toBe("10");
    });

    test("an optional answered slider offers Clear answer, which goes back to no answer", () => {
        const {thumb, answer, clear} = parts(render({min: 0, max: 100, step: 10, startValue: 70}));

        expect(clear.hidden).toBe(false);
        clear.click();

        expect(answer.value).toBe("");
        expect(thumb.getAttribute("aria-valuetext")).toBe("No answer yet");
        expect(clear.hidden).toBe(true);
    });

    test("a required slider has no Clear answer", () => {
        const {clear} = parts(render({min: 0, max: 100, step: 10, startValue: 70}, "en", true));

        expect(clear.hidden).toBe(true);
    });

    test("an answer with a label at the ends and the middle says so in the value text", () => {
        const assets = {
            min: 0, max: 10, step: 1,
            minPlaceholder: "Not likely", maxPlaceholder: "Very likely", middlePlaceholder: "Not sure",
        };
        const valueText = (value: number) => parts(render({...assets, startValue: value})).thumb.getAttribute("aria-valuetext");

        expect(valueText(0)).toBe("0 of 10: Not likely");
        expect(valueText(5)).toBe("5 of 10: Not sure");
        expect(valueText(10)).toBe("10 of 10: Very likely");
        expect(valueText(3)).toBe("3 of 10");
    });

    test("ticks show one per position up to 21 positions, and none above", () => {
        const ticks = (assets: Record<string, any>) => render(assets).querySelectorAll(".magicfeedback-slider-tick").length;

        expect(ticks({min: 0, max: 10, step: 1})).toBe(11);
        expect(ticks({min: 0, max: 100, step: 5})).toBe(21);
        expect(ticks({min: 0, max: 100, step: 1})).toBe(0);
    });

    test("the bubble is hidden when showValue is false", () => {
        const element = render({min: 0, max: 100, step: 10, startValue: 70, showValue: false});

        expect(element.classList.contains("magicfeedback-slider-nobubble")).toBe(true);
    });

    test("the handle is described by the three labels and the hint", () => {
        const {thumb} = parts(render({minPlaceholder: "Low", maxPlaceholder: "High"}));
        const ids = (thumb.getAttribute("aria-describedby") || "").split(" ");

        expect(ids).toHaveLength(4);
        const root = thumb.closest(".magicfeedback-slider") as HTMLElement;
        ids.forEach((id) => expect(root.querySelector(`#${id}`)).not.toBeNull());
    });

    test("a saved position restored through the hidden input moves the handle there", () => {
        const element = render({min: 0, max: 100, step: 10});
        const {thumb, answer} = parts(element);

        answer.value = "30";
        answer.dispatchEvent(new Event("input", {bubbles: true}));

        expect(thumb.getAttribute("aria-valuetext")).toBe("30 of 100");

        answer.value = "";
        answer.dispatchEvent(new Event("input", {bubbles: true}));
        expect(thumb.getAttribute("aria-valuetext")).toBe("No answer yet");
    });

    test("an out-of-scale value from the input is ignored", () => {
        const {thumb, answer} = parts(render({min: 0, max: 100, step: 10, startValue: 50}));

        answer.value = "33";
        answer.dispatchEvent(new Event("input", {bubbles: true}));

        expect(thumb.getAttribute("aria-valuetext")).toBe("50 of 100");
    });

    test("the value text and hint follow the language", () => {
        const {thumb} = parts(render({min: 0, max: 100, step: 10, startValue: 70}, "de"));

        expect(thumb.getAttribute("aria-valuetext")).toBe("70 von 100");
        expect(t("de", "slider.noAnswer")).toBe("Noch keine Antwort");
    });
});

describe("sliderScale", () => {
    test("reads the scale, coercing numeric strings", () => {
        expect(sliderScale({min: "0", max: "10", step: "2"})).toEqual({min: 0, max: 10, step: 2});
    });

    test("defaults to 0 to 100 by 1 when the assets are missing or break the contract", () => {
        const defaults = {min: 0, max: 100, step: 1};

        expect(sliderScale(undefined)).toEqual(defaults);
        expect(sliderScale({min: 5, max: 5})).toEqual(defaults);
        expect(sliderScale({min: 0, max: 100, step: 7})).toEqual(defaults);
        expect(sliderScale({min: 0, max: 1000, step: 1})).toEqual(defaults);
        expect(sliderScale({min: 0, max: 10, step: 0})).toEqual(defaults);
    });

    test("the middle sits on the step grid", () => {
        expect(sliderMiddle({min: 0, max: 100, step: 10})).toBe(50);
        expect(sliderMiddle({min: 1, max: 10, step: 1})).toBe(6);
    });
});

describe("SLIDER Optional marker after the title", () => {
    const sliderQuestion = (require: boolean, id = "s1") => ({
        id,
        title: "How likely are you to recommend us?",
        type: FEEDBACKAPPANSWERTYPE.SLIDER,
        ref: "q_slider",
        require,
        assets: {min: 0, max: 10, step: 1},
    } as unknown as NativeQuestion);

    const titleLabel = (container: HTMLElement) => container.querySelector("label.magicfeedback-label") as HTMLElement;

    test("an optional slider shows the marker inside its title, after the title text", () => {
        const [container] = renderQuestions([sliderQuestion(false)], "standard", "en");
        const label = titleLabel(container);
        const marker = label.querySelectorAll(".magicfeedback-slider-optional");

        expect(marker).toHaveLength(1);
        expect(marker[0].textContent).toBe("Optional");
        expect(label.firstChild?.textContent).toBe("How likely are you to recommend us?");
    });

    test("a required slider has no marker", () => {
        const [container] = renderQuestions([sliderQuestion(true)], "standard", "en");

        expect(container.querySelector(".magicfeedback-slider-optional")).toBeNull();
    });

    test("the marker is no longer in the actions row", () => {
        const [container] = renderQuestions([sliderQuestion(false)], "standard", "en");

        expect(container.querySelector(".magicfeedback-slider-actions .magicfeedback-slider-optional")).toBeNull();
    });

    test("the marker follows the language", () => {
        const [container] = renderQuestions([sliderQuestion(false)], "standard", "de");

        expect(titleLabel(container).querySelector(".magicfeedback-slider-optional")?.textContent).toBe("Optional");
        expect(t("de", "slider.optional")).toBe("Optional");
    });

    test("a page rendered again (back or forward) gets one marker, not two", () => {
        renderQuestions([sliderQuestion(false)], "standard", "en");
        const [again] = renderQuestions([sliderQuestion(false)], "standard", "en");

        expect(titleLabel(again).querySelectorAll(".magicfeedback-slider-optional")).toHaveLength(1);
    });

    test("adding the marker twice to the same title adds one", () => {
        const label = document.createElement("label");
        label.textContent = "Title";

        addSliderOptionalMarker(label, "en");
        addSliderOptionalMarker(label, "en");

        expect(label.querySelectorAll(".magicfeedback-slider-optional")).toHaveLength(1);
    });
});
