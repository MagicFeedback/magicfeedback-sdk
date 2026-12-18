import {t} from "../services/i18n";

/**
 * DD-1372: a link that carries the score (`?<ref>=N&autoadvance=true`) skips
 * the rating page as before; the next page then opens with "You have chosen
 * [N ▾] out of M." on top. Picking another number in the drop down calls
 * `onChange` straight away (no confirmation) and the page stays as it is.
 */

const CHEVRON = '<svg class="magicfeedback-score-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

export type ScorePickerOptions = {
    /** The container of the page's questions: the line goes first in it. */
    container: HTMLElement;
    /** The rating question ref (used for the ids). */
    ref: string;
    value: string;
    min: number;
    max: number;
    language?: string;
    onChange: (value: string) => void | Promise<void>;
};

export function mountScorePicker(options: ScorePickerOptions): HTMLElement {
    const {container, ref, value, min, max, language, onChange} = options;

    const line = document.createElement("div");
    line.className = "magicfeedback-score-summary";

    const select = document.createElement("select");
    select.className = "magicfeedback-score-select";
    select.id = `magicfeedback-score-select-${ref}`;
    for (let n = min; n <= max; n++) {
        const option = document.createElement("option");
        option.value = String(n);
        option.textContent = String(n);
        select.appendChild(option);
    }
    select.value = value;

    // "You have chosen {n} out of {max}." with the drop down in place of {n}.
    const text = t(language, "score.chosen", {max: String(max)});
    const [before, after = ""] = text.split("{n}");
    const label = document.createElement("label");
    label.className = "magicfeedback-score-summary-text";
    label.htmlFor = select.id;
    const wrap = document.createElement("span");
    wrap.className = "magicfeedback-score-select-wrap";
    wrap.appendChild(select);
    wrap.insertAdjacentHTML("beforeend", CHEVRON);
    label.append(document.createTextNode(before), wrap, document.createTextNode(after));
    line.appendChild(label);

    let current = value;
    select.addEventListener("change", () => {
        if (select.value === current) return;
        current = select.value;
        void onChange(current);
    });

    container.insertBefore(line, container.firstChild);
    return line;
}
