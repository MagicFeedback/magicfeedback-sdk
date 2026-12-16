import {describe, expect, test} from "@jest/globals";
import {FEEDBACKAPPANSWERTYPE, NativeQuestion} from "../src/models/types";
import {pointSystemConfig, renderPointSystem} from "../src/render/renderPointSystem";

const render = (assets: Record<string, any> | undefined, language = "en") => renderPointSystem({
    question: {
        id: "q", title: "Split", type: FEEDBACKAPPANSWERTYPE.POINT_SYSTEM, ref: "q_pts",
        value: ["Design", "Code"], assets,
    } as unknown as NativeQuestion,
    format: "standard", language, url: "", isPhone: false, urlParamValue: null,
    maxCharacters: 0, randomPosition: false, direction: "row", order: "ltr",
}).element;

const type = (input: HTMLInputElement, v: string) => {
    input.value = v;
    input.dispatchEvent(new Event("input"));
};

describe("renderPointSystem (DD-1107)", () => {
    test("config defaults to % and 100", () => {
        expect(pointSystemConfig(undefined)).toEqual({unit: "%", total: 100, isPercent: true});
        expect(pointSystemConfig({pointUnit: "  ", pointTotal: 0})).toEqual({unit: "%", total: 100, isPercent: true});
        expect(pointSystemConfig({pointUnit: "Hours", pointTotal: 40})).toEqual({unit: "Hours", total: 40, isPercent: false});
    });

    test("an old question looks and works as before", () => {
        const el = render(undefined);
        expect(el.querySelector(".magicfeedback-point-system-total bdi")!.textContent).toBe("0 / 100 %");
        expect((el.querySelector(".magicfeedback-point-system-left") as HTMLElement).style.display).toBe("none");
        expect(el.querySelector<HTMLInputElement>("input")!.dataset.pointUnit).toBe("%");
    });

    test("Hours / 40 shows the unit, the total and what is left", () => {
        const el = render({pointUnit: "Hours", pointTotal: 40});
        const [a, b] = Array.from(el.querySelectorAll<HTMLInputElement>("input"));
        expect(el.querySelector(".magicfeedback-point-system-total bdi")!.textContent).toBe("0 / 40 Hours");
        type(a, "32");
        expect(el.querySelector(".magicfeedback-point-system-total bdi")!.textContent).toBe("32 / 40 Hours");
        expect(el.querySelector(".magicfeedback-point-system-left")!.textContent).toBe("8 Hours left");
        expect(el.querySelectorAll(".magicfeedback-point-system-input-container span")[0].textContent).toBe("Hours");
        expect(b.dataset.pointUnit).toBe("Hours");
    });

    test("going over the total clamps the field to what is left", () => {
        const el = render({pointUnit: "Hours", pointTotal: 40});
        const [a, b] = Array.from(el.querySelectorAll<HTMLInputElement>("input"));
        type(a, "32");
        type(b, "20");
        expect(b.value).toBe("8");
        expect(a.value).toBe("32");
        expect(el.querySelector(".magicfeedback-point-system-total bdi")!.textContent).toBe("40 / 40 Hours");
    });

    test("Next is enabled only at exactly the total", () => {
        const submit = document.createElement("button");
        submit.id = "magicfeedback-submit";
        document.body.appendChild(submit);
        const el = render({pointUnit: "Hours", pointTotal: 40});
        const [a, b] = Array.from(el.querySelectorAll<HTMLInputElement>("input"));
        type(a, "32");
        expect(submit.hasAttribute("disabled")).toBe(true);
        type(b, "8");
        expect(submit.hasAttribute("disabled")).toBe(false);
        type(b, "7.5");
        expect(submit.hasAttribute("disabled")).toBe(true);
        submit.remove();
    });

    test("decimals add up without float noise", () => {
        const el = render({pointUnit: "Hours", pointTotal: 0.3});
        const [a, b] = Array.from(el.querySelectorAll<HTMLInputElement>("input"));
        type(a, "0.1");
        type(b, "0.2");
        expect(el.querySelector(".magicfeedback-point-system-left")!.textContent).toBe("0 Hours left");
    });
});
