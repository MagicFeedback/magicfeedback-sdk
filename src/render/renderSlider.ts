import {QuestionRenderer} from "./types";
import {parseTitle} from "./helpers";
import {t} from "../services/i18n";

const SVG_NS = "http://www.w3.org/2000/svg";

/** At most this many positions get a tick; above it the ticks hide and only the labels stay. */
const MAX_TICK_POSITIONS = 21;
/** Most positions a slider can have (max - min) / step, so 101 in all. */
const MAX_STEPS = 100;
/** Pixels the pointer has to move before the handle follows it (a tap does nothing). */
const DRAG_THRESHOLD = 4;

export type SliderScale = {min: number; max: number; step: number};

const DEFAULT_SCALE: SliderScale = {min: 0, max: 100, step: 1};

function integerOrNull(raw: unknown): number | null {
    if (raw === undefined || raw === null || raw === "") return null;
    const value = Number(raw);
    return Number.isInteger(value) ? value : null;
}

/**
 * The scale the assets describe. The API validates them; anything that breaks
 * the contract (max not above min, a step that never lands on max, more than
 * 101 positions) falls back to the defaults 0 to 100 by 1 instead of drawing a
 * slider that cannot be answered.
 */
export function sliderScale(assets: Record<string, any> | undefined): SliderScale {
    const min = integerOrNull(assets?.min) ?? DEFAULT_SCALE.min;
    const max = integerOrNull(assets?.max) ?? DEFAULT_SCALE.max;
    const step = integerOrNull(assets?.step) ?? DEFAULT_SCALE.step;
    const range = max - min;

    const valid = range > 0 && step > 0 && range % step === 0 && range / step <= MAX_STEPS;
    return valid ? {min, max, step} : DEFAULT_SCALE;
}

/** True when `value` is one of the positions of `scale`. */
export function isSliderPosition(value: number, scale: SliderScale): boolean {
    return Number.isInteger(value) && value >= scale.min && value <= scale.max
        && (value - scale.min) % scale.step === 0;
}

/** The middle position, on the step grid (the handle waits there before the first answer). */
export function sliderMiddle(scale: SliderScale): number {
    return scale.min + Math.round((scale.max - scale.min) / 2 / scale.step) * scale.step;
}

/** The starting answer from assets.startValue, or null: no answer until the respondent drags. */
function startPosition(assets: Record<string, any> | undefined, scale: SliderScale): number | null {
    const start = integerOrNull(assets?.startValue);
    return start !== null && isSliderPosition(start, scale) ? start : null;
}

function closeIcon(): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("aria-hidden", "true");

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M6 6l12 12M18 6L6 18");
    svg.appendChild(path);

    return svg;
}

let sliderUid = 0;

/**
 * The "Optional" marker after the title of an optional SLIDER, as in the
 * approved mockup. The title label is built by renderContainer, which calls
 * this once per label; a label that already has the marker keeps one.
 */
export function addSliderOptionalMarker(label: HTMLElement, language: string): void {
    if (label.querySelector(".magicfeedback-slider-optional")) return;

    const optional = document.createElement("span");
    optional.classList.add("magicfeedback-slider-optional");
    optional.textContent = t(language, "slider.optional");
    label.appendChild(optional);
}

/**
 * SLIDER: a numeric scale the respondent drags to a position.
 *
 * The handle is a role="slider" element, not an <input type="range">: a range
 * jumps to the tap on the track, and the respondent must only answer by
 * dragging the handle (or with the keys). Nothing is answered until the
 * respondent moves the handle, unless assets.startValue starts it somewhere.
 *
 * The answer is a hidden input named after the ref, holding the position as a
 * string ("70"), or "" while untouched, so the form collects it like a
 * RATING_NUMBER and an untouched question sends no answer.
 */
export const renderSlider: QuestionRenderer = ({question, language}) => {
    const elementTypeClass = "magicfeedback-slider";
    const {ref, assets} = question;
    const required = !!question.require;

    const scale = sliderScale(assets);
    const {min, max, step} = scale;
    const span = max - min;
    const positions = span / step;
    const middle = sliderMiddle(scale);
    const showValue = assets?.showValue !== false;

    const id = `magicfeedback-slider-${++sliderUid}`;

    const root = document.createElement("div");
    root.classList.add(elementTypeClass);
    if (!showValue) root.classList.add("magicfeedback-slider-nobubble");

    const answer = document.createElement("input");
    answer.type = "hidden";
    answer.name = ref;
    answer.classList.add("magicfeedback-input", "magicfeedback-slider-input");

    // Track: rail, fill, ticks and the handle, which is the only drag target.
    const area = document.createElement("div");
    area.classList.add("magicfeedback-slider-area");

    const rail = document.createElement("div");
    rail.classList.add("magicfeedback-slider-rail");
    const fill = document.createElement("span");
    fill.classList.add("magicfeedback-slider-fill");
    rail.appendChild(fill);

    const ticks = document.createElement("div");
    ticks.classList.add("magicfeedback-slider-ticks");
    ticks.setAttribute("aria-hidden", "true");
    if (positions <= MAX_TICK_POSITIONS - 1) {
        for (let i = 0; i <= positions; i++) {
            const tick = document.createElement("span");
            tick.classList.add("magicfeedback-slider-tick");
            tick.style.left = `${(i / positions) * 100}%`;
            ticks.appendChild(tick);
        }
    }

    const thumb = document.createElement("div");
    thumb.classList.add("magicfeedback-slider-thumb");
    thumb.setAttribute("role", "slider");
    thumb.tabIndex = 0;
    thumb.setAttribute("aria-valuemin", String(min));
    thumb.setAttribute("aria-valuemax", String(max));
    const sliderLabel = parseTitle(assets?.ariaLabel, language)
        || (typeof question.title === "string" ? question.title.replace(/<[^>]*>/g, "") : "");
    if (sliderLabel) thumb.setAttribute("aria-label", sliderLabel);

    const bubble = document.createElement("span");
    bubble.classList.add("magicfeedback-slider-bubble");
    bubble.setAttribute("aria-hidden", "true");
    thumb.appendChild(bubble);

    area.appendChild(rail);
    area.appendChild(ticks);
    area.appendChild(thumb);

    // Labels: min, middle and max, each in its own cell of a three-column grid.
    const labels = document.createElement("div");
    labels.classList.add("magicfeedback-slider-labels");
    const minLabel = assets?.minPlaceholder ?? "";
    const maxLabel = assets?.maxPlaceholder ?? "";
    const middleLabel = assets?.middlePlaceholder ?? "";
    const labelCell = (cellId: string, text: string) => {
        const cell = document.createElement("span");
        cell.id = `${id}-${cellId}`;
        cell.textContent = text;
        labels.appendChild(cell);
    };
    labelCell("min", minLabel);
    labelCell("mid", middleLabel);
    labelCell("max", maxLabel);

    const hint = document.createElement("div");
    hint.id = `${id}-hint`;
    hint.classList.add("magicfeedback-slider-hint");
    hint.setAttribute("aria-live", "polite");

    thumb.setAttribute(
        "aria-describedby",
        [`${id}-min`, `${id}-mid`, `${id}-max`, `${id}-hint`].join(" "),
    );

    // Actions: "Clear answer" for an optional question once it is answered.
    // The "Optional" marker sits after the title (addSliderOptionalMarker).
    const actions = document.createElement("div");
    actions.classList.add("magicfeedback-slider-actions");

    const clear = document.createElement("button");
    clear.type = "button";
    clear.classList.add("magicfeedback-slider-clear");
    clear.appendChild(closeIcon());
    clear.appendChild(document.createTextNode(t(language, "slider.clear")));
    actions.appendChild(clear);

    root.appendChild(answer);
    root.appendChild(area);
    root.appendChild(labels);
    root.appendChild(hint);
    root.appendChild(actions);

    // State: `value` is null until the respondent answers.
    let value: number | null = startPosition(assets, scale);

    const snap = (v: number) => Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step));

    const labelFor = (v: number): string =>
        v === min ? minLabel : v === max ? maxLabel : (v === middle && middleLabel) ? middleLabel : "";

    const draw = () => {
        const pos = ((value ?? middle) - min) / span;
        root.style.setProperty("--slider-pos", String(pos));
        root.style.setProperty("--slider-fill", `${pos * 100}%`);
        root.classList.toggle("magicfeedback-slider-untouched", value === null);

        answer.value = value === null ? "" : String(value);

        if (value === null) {
            thumb.setAttribute("aria-valuenow", String(middle));
            thumb.setAttribute("aria-valuetext", t(language, "slider.noAnswer"));
            hint.textContent = t(language, required ? "slider.hint" : "slider.hintOptional");
            bubble.textContent = "";
            clear.hidden = true;
        } else {
            const label = labelFor(value);
            thumb.setAttribute("aria-valuenow", String(value));
            thumb.setAttribute(
                "aria-valuetext",
                t(language, "slider.valueOf", {n: value, max}) + (label ? `: ${label}` : ""),
            );
            bubble.textContent = String(value);
            hint.textContent = "";
            clear.hidden = required;
        }
    };

    const set = (raw: number | null) => {
        value = raw === null ? null : snap(raw);
        draw();
    };

    // Drag: only the handle, and only after the pointer has really moved.
    let drag: {x: number; moved: boolean} | null = null;

    thumb.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        thumb.focus();
        thumb.setPointerCapture?.(event.pointerId);
        drag = {x: event.clientX, moved: false};
    });

    thumb.addEventListener("pointermove", (event) => {
        if (!drag) return;
        if (!drag.moved && Math.abs(event.clientX - drag.x) < DRAG_THRESHOLD) return;
        drag.moved = true;

        const bounds = rail.getBoundingClientRect();
        if (bounds.width <= 0) return;
        set(min + ((event.clientX - bounds.left) / bounds.width) * span);
    });

    const endDrag = () => {
        drag = null;
    };
    thumb.addEventListener("pointerup", endDrag);
    thumb.addEventListener("pointercancel", endDrag);

    // Keys: from untouched, an arrow or page key puts the handle in the middle;
    // then arrows move one step and Page keys about a tenth of the range.
    const bigStep = Math.max(step, Math.round(span / 10 / step) * step);
    const moves: Record<string, number> = {
        ArrowRight: step,
        ArrowUp: step,
        ArrowLeft: -step,
        ArrowDown: -step,
        PageUp: bigStep,
        PageDown: -bigStep,
    };

    thumb.addEventListener("keydown", (event) => {
        let next: number;
        if (event.key === "Home") next = min;
        else if (event.key === "End") next = max;
        else if (event.key in moves) next = value === null ? middle : value + moves[event.key];
        else return;

        event.preventDefault();
        set(next);
    });

    clear.addEventListener("click", () => {
        set(null);
        thumb.focus();
    });

    // A saved answer restored onto the page (resume, prefill) arrives as the
    // hidden input's value; show it the same way a drag would.
    answer.addEventListener("input", () => {
        if (answer.value === "") {
            value = null;
            draw();
            return;
        }
        const restored = Number(answer.value);
        if (isSliderPosition(restored, scale)) {
            value = restored;
            draw();
        }
    });

    draw();

    return {element: root, elementTypeClass};
};
