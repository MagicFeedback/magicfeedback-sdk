import {describe, expect, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeQuestion} from "../src/models/types";
import {renderRatingEmoji} from "../src/render/renderRatingEmoji";

const render = (assets: Record<string, any> = {}) => renderRatingEmoji({
    question: {
        id: "q-emoji", title: "How was it?", type: FEEDBACKAPPANSWERTYPE.RATING_EMOJI,
        ref: "q_emoji", require: false, assets,
    } as unknown as NativeQuestion,
    format: "standard", language: "en", url: "", isPhone: false, urlParamValue: null,
    maxCharacters: 0, randomPosition: false, direction: "row", order: "ltr",
} as any).element;

describe("renderRatingEmoji labels under each smiley (DD-1108)", () => {
    test("without per-emoji texts it keeps the end labels", () => {
        const el = render({min: 1, max: 5, minPlaceholder: "Bad", maxPlaceholder: "Great"});
        expect(el.querySelectorAll(".magicfeedback-rating-option-caption").length).toBe(0);
        expect(el.querySelector(".magicfeedback-rating-placeholder")?.textContent).toBe("BadGreat");
    });

    test("with texts it shows one under each smiley and hides the end labels", () => {
        const el = render({
            min: 1, max: 5, minPlaceholder: "Bad", maxPlaceholder: "Great",
            numberPlaceholders: {1: "Very bad", 3: "OK", 5: "Very good"},
        });
        const captions = [...el.querySelectorAll(".magicfeedback-rating-option-caption")].map((c) => c.textContent);
        expect(captions).toEqual(["Very bad", "OK", "Very good"]);
        expect(el.querySelector(".magicfeedback-rating-placeholder")).toBeNull();
        expect(el.querySelectorAll(".magicfeedback-rating-option--captioned").length).toBe(5);
        expect(el.querySelector<HTMLInputElement>("#rating-q_emoji-3")?.getAttribute("aria-label")).toBe("3 — OK");
    });

    test("blank texts count as none", () => {
        const el = render({min: 1, max: 5, minPlaceholder: "Bad", numberPlaceholders: {1: "  "}});
        expect(el.querySelectorAll(".magicfeedback-rating-option-caption").length).toBe(0);
        expect(el.querySelector(".magicfeedback-rating-placeholder")?.textContent).toBe("Bad");
    });
});
