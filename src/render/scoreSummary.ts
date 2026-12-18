import {t} from "../services/i18n";
import {cancelAutoAdvance} from "../utils/autoAdvance";

/**
 * DD-1372: a link that carries the score (`?<ref>=N&autoadvance=true`) opens
 * on "You have chosen N out of M" with a button to change it, instead of the
 * scale. Picking another number replaces N and calls `onChange`; the scale
 * is hidden again so the visitor goes on with "Next".
 */

const SVG_OPEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const ICON_CHECK = `${SVG_OPEN}<path d="M20 6 9 17l-5-5"/></svg>`;
const ICON_PEN = `${SVG_OPEN}<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`;
const ICON_CLOSE = `${SVG_OPEN}<path d="M18 6 6 18M6 6l12 12"/></svg>`;

export type ScoreSummaryOptions = {
    /** The `.magicfeedback-div` of the rating question. */
    wrapper: HTMLElement;
    /** The question ref: the name of its radio inputs. */
    ref: string;
    /** Highest number of the scale (the "M" of "out of M"). */
    max: number;
    language?: string;
    /** Called with the new score once the visitor picks another number. */
    onChange: (value: string) => void | Promise<void>;
};

function button(className: string, icon: string, text: string): HTMLButtonElement {
    const el = document.createElement("button");
    el.type = "button";
    el.className = className;
    el.innerHTML = icon;
    const label = document.createElement("span");
    label.textContent = text;
    el.appendChild(label);
    return el;
}

function checkedValue(wrapper: HTMLElement, ref: string): string {
    const inputs = Array.from(wrapper.querySelectorAll<HTMLInputElement>("input.magicfeedback-input"));
    return inputs.find((input) => input.name === ref && input.checked)?.value ?? "";
}

/** Builds the summary around an already rendered rating question. Returns false when the scale is not there. */
export function mountScoreSummary(opts: ScoreSummaryOptions): boolean {
    const {wrapper, ref, max, language, onChange} = opts;
    const scale = wrapper.querySelector<HTMLElement>(".magicfeedback-rating-number");
    if (!scale) return false;

    let current = checkedValue(wrapper, ref);
    if (!current) return false;

    const summary = document.createElement("div");
    summary.className = "magicfeedback-score-summary";
    summary.setAttribute("role", "status");
    summary.setAttribute("aria-live", "polite");

    const text = document.createElement("span");
    text.className = "magicfeedback-score-summary-text";
    const paint = () => {
        text.innerHTML = ICON_CHECK;
        const message = document.createElement("span");
        // The number is bold: split the translated text around it.
        const [before, after] = t(language, "score.chosen", {n: "\u0000", max}).split("\u0000");
        message.appendChild(document.createTextNode(before));
        const bold = document.createElement("strong");
        bold.textContent = current;
        message.appendChild(bold);
        message.appendChild(document.createTextNode(after ?? ""));
        text.appendChild(message);
    };
    paint();

    const change = button("magicfeedback-score-change", ICON_PEN, t(language, "score.change"));
    summary.append(text, change);

    const keep = button("magicfeedback-score-keep", ICON_CLOSE, "");
    const paintKeep = () => {
        (keep.lastElementChild as HTMLElement).textContent = t(language, "score.keep", {n: current});
    };
    paintKeep();
    const editActions = document.createElement("div");
    editActions.className = "magicfeedback-score-edit-actions";
    editActions.appendChild(keep);

    const showSummary = () => {
        scale.style.display = "none";
        editActions.style.display = "none";
        summary.style.display = "";
    };
    const showScale = () => {
        summary.style.display = "none";
        scale.style.display = "";
        editActions.style.display = "";
        scale.querySelector<HTMLInputElement>("input:checked")?.focus();
    };

    scale.parentElement?.insertBefore(summary, scale);
    scale.insertAdjacentElement("afterend", editActions);
    showSummary();

    change.addEventListener("click", showScale);
    keep.addEventListener("click", showSummary);

    // The scale's own auto-advance would send the page: this is a change of
    // the score, not an answer to the page, so it is cancelled.
    scale.addEventListener("change", () => {
        cancelAutoAdvance(wrapper);
        const value = checkedValue(wrapper, ref);
        if (!value) return;
        const changed = value !== current;
        current = value;
        paint();
        paintKeep();
        showSummary();
        change.focus();
        if (changed) void onChange(value);
    });

    return true;
}
