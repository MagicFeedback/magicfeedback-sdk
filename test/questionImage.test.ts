import {describe, expect, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE} from "../src/models/types";
import {isTallImage, renderQuestionImage} from "../src/render/questionImage";
import {renderQuestions} from "../src/services/questions.service";

const withImage = (type: FEEDBACKAPPANSWERTYPE) => ({
    id: "q1", title: "Title", type, ref: "q1", require: false, value: [], defaultValue: "",
    assets: {general: "https://example.com/a.png"},
}) as any;

const sizeImage = (wrapper: HTMLElement, w: number, h: number) => {
    const img = wrapper.querySelector("img") as HTMLImageElement;
    Object.defineProperty(img, "naturalWidth", {value: w, configurable: true});
    Object.defineProperty(img, "naturalHeight", {value: h, configurable: true});
    img.dispatchEvent(new Event("load"));
};

describe("DD-1109 question image", () => {
    test("ratio above 1.5 is tall", () => {
        expect(isTallImage(400, 700)).toBe(true);
        expect(isTallImage(400, 600)).toBe(false);
        expect(isTallImage(0, 0)).toBe(false);
    });

    test("normal image shows whole, no button", () => {
        const w = renderQuestionImage("https://example.com/a.png", "en");
        sizeImage(w, 800, 600);
        expect(w.classList.contains("magicfeedback-image-tall")).toBe(false);
        expect(w.querySelector("button")).toBeNull();
    });

    test("tall image gets a preview, a button with an icon and a viewer", () => {
        const w = renderQuestionImage("https://example.com/a.png", "en");
        sizeImage(w, 400, 3000);
        expect(w.classList.contains("magicfeedback-image-tall")).toBe(true);
        const button = w.querySelector("button") as HTMLButtonElement;
        expect(button.textContent).toBe("Tap to see full image");
        expect(button.querySelector("svg")).not.toBeNull();
        button.click();
        const viewer = document.querySelector(".magicfeedback-image-viewer") as HTMLElement;
        expect(viewer).not.toBeNull();
        expect(viewer.querySelector("img")!.getAttribute("src")).toBe("https://example.com/a.png");
        (viewer.querySelector(".magicfeedback-image-viewer-close") as HTMLButtonElement).click();
        expect(document.querySelector(".magicfeedback-image-viewer")).toBeNull();
    });

    test("image comes before the title, without inline 400px, for any type", () => {
        for (const type of [FEEDBACKAPPANSWERTYPE.TEXT, FEEDBACKAPPANSWERTYPE.RATING_STAR, FEEDBACKAPPANSWERTYPE.DATE]) {
            const els = renderQuestions([withImage(type)] as any, "app", "en", "", () => {});
            const container = els[0] as HTMLElement;
            const kids = Array.from(container.children);
            const imgIdx = kids.findIndex((c) => c.classList.contains("magicfeedback-image-wrapper"));
            const labelIdx = kids.findIndex((c) => c.classList.contains("magicfeedback-label"));
            expect(imgIdx).toBeGreaterThanOrEqual(0);
            expect(imgIdx).toBeLessThan(labelIdx);
            expect(container.querySelector("img")!.style.height).toBe("");
        }
    });
});
