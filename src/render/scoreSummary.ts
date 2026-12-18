import {t} from "../services/i18n";

/**
 * DD-1372: a link that carries the score (`?<ref>=N&autoadvance=true`) skips
 * the rating page as before; the next page then opens with
 * "Your rating: N out of M · Change answer ⌄" on top. "Change answer" opens a
 * list of the scale (the end labels of the question next to its ends); a pick
 * calls `onChange` straight away, with no confirmation, and the page stays.
 */

const SVG = (path: string, className: string) =>
    `<svg class="${className}" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const CHEVRON = SVG('<path d="m6 9 6 6 6-6"/>', "magicfeedback-score-chevron");
const CHECK = SVG('<path d="M20 6 9 17l-5-5"/>', "magicfeedback-score-check");

export type ScorePickerOptions = {
    /** The container of the page's questions: the line goes first in it. */
    container: HTMLElement;
    /** The rating question ref (used for the ids). */
    ref: string;
    value: string;
    min: number;
    max: number;
    /** Text next to a number, e.g. "Very unhappy" next to the lowest one. */
    labels?: Record<string, string>;
    language?: string;
    onChange: (value: string) => void | Promise<void>;
};

export function mountScorePicker(options: ScorePickerOptions): HTMLElement {
    const {container, ref, min, max, labels = {}, language, onChange} = options;
    let current = options.value;
    const id = `magicfeedback-score-${ref}`;

    const line = document.createElement("div");
    line.className = "magicfeedback-score-summary";

    const label = document.createElement("span");
    label.className = "magicfeedback-score-label";
    label.textContent = t(language, "score.yourRating");

    const value = document.createElement("strong");
    value.className = "magicfeedback-score-value";
    value.setAttribute("aria-live", "polite");
    const showValue = () => {
        value.textContent = t(language, "score.outOf", {n: current, max: String(max)});
    };
    showValue();

    const sep = document.createElement("span");
    sep.className = "magicfeedback-score-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = "·";

    const anchor = document.createElement("span");
    anchor.className = "magicfeedback-score-change-wrap";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "magicfeedback-score-change";
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", `${id}-options`);
    button.innerHTML = `<span>${escapeHtml(t(language, "score.change"))}</span>${CHEVRON}`;

    const list = document.createElement("ul");
    list.className = "magicfeedback-score-options";
    list.id = `${id}-options`;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", t(language, "score.yourRating").replace(/[:：]\s*$/, ""));
    list.hidden = true;

    const options$: HTMLLIElement[] = [];
    for (let n = min; n <= max; n++) {
        const item = document.createElement("li");
        item.className = "magicfeedback-score-option";
        item.id = `${id}-option-${n}`;
        item.setAttribute("role", "option");
        item.tabIndex = -1;
        item.dataset.value = String(n);
        const hint = labels[String(n)];
        item.innerHTML = `<span class="magicfeedback-score-option-number">${n}</span>` +
            (hint ? `<span class="magicfeedback-score-option-hint">${escapeHtml(hint)}</span>` : "") +
            CHECK;
        options$.push(item);
        list.appendChild(item);
    }

    const markSelected = () => options$.forEach((item) =>
        item.setAttribute("aria-selected", String(item.dataset.value === current)));
    markSelected();

    const isOpen = () => !list.hidden;
    const close = (focusButton: boolean) => {
        if (!isOpen()) return;
        list.hidden = true;
        button.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", onOutside, true);
        if (focusButton) button.focus();
    };
    const open = () => {
        list.hidden = false;
        button.setAttribute("aria-expanded", "true");
        (options$.find((item) => item.dataset.value === current) ?? options$[0])?.focus();
        document.addEventListener("pointerdown", onOutside, true);
    };
    const onOutside = (event: Event) => {
        if (!anchor.contains(event.target as Node)) close(false);
    };
    const choose = (item: HTMLLIElement) => {
        const picked = item.dataset.value as string;
        close(true);
        if (picked === current) return;
        current = picked;
        showValue();
        markSelected();
        void onChange(current);
    };

    button.addEventListener("click", () => (isOpen() ? close(true) : open()));
    button.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            open();
        }
    });
    list.addEventListener("click", (event) => {
        const item = (event.target as HTMLElement).closest<HTMLLIElement>(".magicfeedback-score-option");
        if (item) choose(item);
    });
    list.addEventListener("keydown", (event) => {
        const index = options$.indexOf(document.activeElement as HTMLLIElement);
        const move = (to: number) => options$[Math.max(0, Math.min(options$.length - 1, to))]?.focus();
        switch (event.key) {
            case "ArrowDown": move(index + 1); break;
            case "ArrowUp": move(index - 1); break;
            case "Home": move(0); break;
            case "End": move(options$.length - 1); break;
            case "Enter":
            case " ":
                if (index >= 0) choose(options$[index]);
                break;
            case "Escape": close(true); break;
            case "Tab": close(false); return;
            default: return;
        }
        event.preventDefault();
        // Keep the survey's own Enter (send the page) out of the list.
        event.stopPropagation();
    });

    anchor.append(button, list);
    line.append(label, value, sep, anchor);
    container.insertBefore(line, container.firstChild);
    return line;
}

function escapeHtml(text: string): string {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}
