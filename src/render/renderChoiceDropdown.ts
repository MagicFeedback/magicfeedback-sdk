import {placeholder} from "../services/placeholder";
import {t} from "../services/i18n";
import {RenderContext, RenderResult} from "./types";

/** Below this the dropdown opens as a full-height sheet. */
const PHONE_MAX_WIDTH = 600;

let instance = 0;

const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const ICON_CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const ICON_TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';

/** Case and accent blind, so "espana" finds "España". */
export function normalizeForSearch(text: string): string {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
}

function iconButton(className: string, icon: string, text: string, ariaLabel?: string): HTMLButtonElement {
    const button = el("button", className);
    button.type = "button";
    button.innerHTML = icon;
    if (text) {
        const span = el("span");
        span.textContent = text;
        button.appendChild(span);
    }
    if (ariaLabel) button.setAttribute("aria-label", ariaLabel);
    return button;
}

/** Puts the matched part of `label` in a <mark>, built from text nodes only. */
function highlight(target: HTMLElement, label: string, query: string) {
    target.textContent = "";
    const index = query ? normalizeForSearch(label).indexOf(normalizeForSearch(query)) : -1;
    if (index < 0) {
        target.textContent = label;
        return;
    }
    target.appendChild(document.createTextNode(label.slice(0, index)));
    const mark = el("mark");
    mark.textContent = label.slice(index, index + query.length);
    target.appendChild(mark);
    target.appendChild(document.createTextNode(label.slice(index + query.length)));
}

/**
 * MULTIPLECHOICE with `assets.display = "dropdown"` (DD-1095): a field with
 * the picked options as chips, and a searchable list to tick several.
 *
 * The answer is still held by one hidden checkbox per option, with the same
 * name, value and classes as the checkbox list, so collecting answers, Back,
 * conditions and analytics don't know the difference. The dropdown only reads
 * and ticks those checkboxes.
 */
export function renderChoiceDropdown(ctx: RenderContext, options: string[], exclusiveAnswers: string[]): RenderResult {
    const {question, language, urlParamValue, isPhone} = ctx;
    const {ref, defaultValue, assets} = question;
    const id = `mf-ms-${++instance}`;
    const maxOptions = Number(assets?.maxOptions) || 0;
    const extraOptionText: string | undefined = assets?.extraOption ? assets?.extraOptionText : undefined;
    const searchText = (assets?.searchPlaceholder && String(assets.searchPlaceholder).trim()) || t(language, "multiSelect.search");

    const element = el("div", "magicfeedback-multiselect");
    const elementTypeClass = "magicfeedback-checkbox";

    // The answer: hidden checkboxes, as the checkbox list renders them.
    const store = el("div", "magicfeedback-multiselect-store");
    store.hidden = true;
    const boxes = options.map((option, index) => {
        const input = el("input", "magicfeedback-checkbox magicfeedback-input");
        input.type = "checkbox";
        input.id = `rating-${ref}-${index}`;
        input.name = ref;
        input.value = option;
        input.tabIndex = -1;
        if (option === defaultValue || option === urlParamValue) input.checked = true;
        store.appendChild(input);
        return input;
    });

    // The field: chips, the search box and a chevron.
    const field = el("div", "magicfeedback-multiselect-field");
    const chips = el("div", "magicfeedback-multiselect-chips");
    const search = el("input", "magicfeedback-multiselect-search");
    search.type = "text";
    search.autocomplete = "off";
    search.setAttribute("role", "combobox");
    search.setAttribute("aria-autocomplete", "list");
    search.setAttribute("aria-expanded", "false");
    search.setAttribute("aria-controls", `${id}-list`);
    search.setAttribute("aria-label", searchText);
    const chevron = el("span", "magicfeedback-multiselect-chevron");
    chevron.innerHTML = ICON_CHEVRON;
    chips.appendChild(search);
    field.append(chips, chevron);

    // The list. On a phone it is a full-height sheet with its own search box.
    const popup = el("div", "magicfeedback-multiselect-popup");
    popup.hidden = true;
    const sheetHead = el("div", "magicfeedback-multiselect-sheet-head");
    const sheetSearchWrap = el("div", "magicfeedback-multiselect-sheet-search");
    sheetSearchWrap.innerHTML = ICON_SEARCH;
    const sheetSearch = el("input", "magicfeedback-multiselect-search");
    sheetSearch.type = "text";
    sheetSearch.autocomplete = "off";
    sheetSearch.setAttribute("aria-label", searchText);
    sheetSearch.setAttribute("aria-controls", `${id}-list`);
    sheetSearch.placeholder = searchText;
    sheetSearchWrap.appendChild(sheetSearch);
    const close = iconButton("magicfeedback-multiselect-close", ICON_X, "", t(language, "multiSelect.done"));
    sheetHead.append(sheetSearchWrap, close);

    const summary = el("div", "magicfeedback-multiselect-summary");
    const list = el("div", "magicfeedback-multiselect-list");
    list.id = `${id}-list`;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-multiselectable", "true");

    const foot = el("div", "magicfeedback-multiselect-foot");
    const count = el("span", "magicfeedback-multiselect-count");
    const clear = iconButton("magicfeedback-multiselect-clear", ICON_TRASH, t(language, "multiSelect.clear"));
    const done = iconButton("magicfeedback-multiselect-done", ICON_CHECK, t(language, "multiSelect.done"));
    foot.append(count, clear, done);
    popup.append(sheetHead, summary, list, foot);

    const limit = el("div", "magicfeedback-multiselect-limit");
    limit.setAttribute("aria-live", "polite");

    element.append(store, field, popup, limit);

    // "Other": its text field shows under the dropdown while it is ticked.
    let extraInput: HTMLInputElement | null = null;
    if (extraOptionText && options.includes(extraOptionText)) {
        extraInput = el("input", "magicfeedback-extra-option magicfeedback-input");
        extraInput.type = "text";
        extraInput.placeholder = assets?.extraOptionPlaceholder || placeholder.answer(language || "en");
        extraInput.id = `extra-option-${ref}`;
        extraInput.name = `extra-option-${ref}`;
        extraInput.style.display = "none";
        element.appendChild(extraInput);
    }

    let query = "";
    let active = 0;
    let open = false;
    let sheet = false;

    const picked = () => boxes.filter((box) => box.checked).map((box) => box.value);
    const visible = () => options.filter((option) => normalizeForSearch(option).includes(normalizeForSearch(query)));
    const nonExclusiveCount = () => picked().filter((value) => !exclusiveAnswers.includes(value)).length;
    const isFull = () => maxOptions > 0 && nonExclusiveCount() >= maxOptions;

    function setChecked(option: string, checked: boolean) {
        const box = boxes.find((b) => b.value === option);
        if (!box || box.checked === checked) return;
        box.checked = checked;
        box.dispatchEvent(new Event("change", {bubbles: true}));
    }

    function toggle(option: string) {
        const box = boxes.find((b) => b.value === option);
        if (!box) return;
        if (box.checked) {
            setChecked(option, false);
        } else if (exclusiveAnswers.includes(option)) {
            // An exclusive answer ("None of these") clears the rest.
            options.forEach((other) => setChecked(other, other === option));
        } else {
            if (isFull()) return;
            exclusiveAnswers.forEach((exclusive) => setChecked(exclusive, false));
            setChecked(option, true);
        }
        draw();
    }

    function drawChips() {
        chips.querySelectorAll(".magicfeedback-multiselect-chip").forEach((chip) => chip.remove());
        picked().forEach((value) => {
            const chip = el("span", "magicfeedback-multiselect-chip");
            const text = el("span");
            text.textContent = value;
            const remove = iconButton("magicfeedback-multiselect-chip-remove", ICON_X, "", `${t(language, "upload.remove")} ${value}`);
            remove.tabIndex = -1;
            remove.addEventListener("click", (event) => {
                event.stopPropagation();
                setChecked(value, false);
                draw();
            });
            chip.append(text, remove);
            chips.insertBefore(chip, search);
        });
    }

    function drawList() {
        const shown = visible();
        if (active >= shown.length) active = Math.max(0, shown.length - 1);
        list.textContent = "";
        const full = isFull();
        shown.forEach((option, index) => {
            const row = el("div", "magicfeedback-multiselect-option");
            const index0 = options.indexOf(option);
            row.id = `${id}-o${index0}`;
            row.setAttribute("role", "option");
            const checked = boxes[index0].checked;
            const disabled = !checked && full && !exclusiveAnswers.includes(option);
            row.setAttribute("aria-selected", String(checked));
            if (disabled) row.setAttribute("aria-disabled", "true");
            row.classList.toggle("is-checked", checked);
            row.classList.toggle("is-active", index === active);
            row.classList.toggle("is-disabled", disabled);
            const tick = el("span", "magicfeedback-multiselect-tick");
            tick.innerHTML = ICON_CHECK;
            const label = el("span", "magicfeedback-multiselect-label");
            highlight(label, option, query);
            row.append(tick, label);
            row.addEventListener("mousedown", (event) => event.preventDefault());
            row.addEventListener("click", () => {
                if (disabled) return;
                active = index;
                toggle(option);
            });
            list.appendChild(row);
        });
        if (!shown.length) {
            const empty = el("div", "magicfeedback-multiselect-empty");
            empty.textContent = t(language, "multiSelect.noMatches");
            list.appendChild(empty);
        }
        const current = shown[active];
        const activeId = current !== undefined ? `${id}-o${options.indexOf(current)}` : "";
        [search, sheetSearch].forEach((input) => {
            if (activeId && open) input.setAttribute("aria-activedescendant", activeId);
            else input.removeAttribute("aria-activedescendant");
        });
        if (open) {
            const row = list.querySelector<HTMLElement>(".is-active");
            if (row && typeof row.scrollIntoView === "function") row.scrollIntoView({block: "nearest"});
        }
    }

    function draw() {
        const values = picked();
        drawChips();
        search.placeholder = values.length ? "" : searchText;
        drawList();
        count.textContent = t(language, "multiSelect.selected", {n: values.length});
        summary.textContent = values.length ? `${count.textContent} · ${values.join(", ")}` : "";
        const full = isFull();
        limit.textContent = full ? t(language, "multiSelect.maxReached", {n: maxOptions}) : "";
        limit.hidden = !full;
        popup.hidden = !open;
        element.classList.toggle("is-open", open);
        element.classList.toggle("is-sheet", open && sheet);
        search.setAttribute("aria-expanded", String(open));
        if (extraInput) extraInput.style.display = extraOptionText && values.includes(extraOptionText) ? "block" : "none";
    }

    const phoneSized = () => isPhone || (typeof window !== "undefined" && window.innerWidth < PHONE_MAX_WIDTH);

    function openList() {
        if (open) return;
        open = true;
        sheet = phoneSized();
        if (sheet) {
            // The field's own box would open the keyboard under the sheet.
            sheetSearch.value = query;
            draw();
            sheetSearch.focus();
        } else {
            draw();
        }
    }

    function closeList(focusField = false) {
        if (!open) return;
        const wasSheet = sheet;
        open = false;
        sheet = false;
        draw();
        if (focusField || wasSheet) search.focus({preventScroll: wasSheet});
    }

    function onQuery(value: string) {
        query = value;
        active = 0;
        if (!open) openList();
        draw();
    }

    function onKey(event: KeyboardEvent) {
        const shown = visible();
        const input = event.target as HTMLInputElement;
        switch (event.key) {
            case "ArrowDown":
                event.preventDefault();
                if (!open) openList();
                else active = Math.min(active + 1, shown.length - 1);
                draw();
                break;
            case "ArrowUp":
                event.preventDefault();
                active = Math.max(active - 1, 0);
                draw();
                break;
            case "Home":
            case "End":
                if (!open || input.value) return;
                event.preventDefault();
                active = event.key === "Home" ? 0 : shown.length - 1;
                draw();
                break;
            case "Enter":
                // Never let Enter send the page from inside the dropdown.
                event.preventDefault();
                if (!open) openList();
                else if (shown[active] !== undefined) toggle(shown[active]);
                break;
            case " ":
                if (input.value) return;
                event.preventDefault();
                if (!open) openList();
                else if (shown[active] !== undefined) toggle(shown[active]);
                break;
            case "Escape":
                if (!open) return;
                event.preventDefault();
                event.stopPropagation();
                closeList(true);
                break;
            case "Backspace":
                if (input.value) return;
                {
                    const values = picked();
                    if (values.length) {
                        setChecked(values[values.length - 1], false);
                        draw();
                    }
                }
                break;
            case "Tab":
                if (!sheet) closeList();
                break;
        }
    }

    field.addEventListener("mousedown", (event) => {
        if (event.target !== search) event.preventDefault();
    });
    field.addEventListener("click", () => {
        if (phoneSized()) {
            openList();
            return;
        }
        search.focus();
        openList();
    });
    search.addEventListener("focus", () => {
        if (!phoneSized()) openList();
    });
    search.addEventListener("input", () => onQuery(search.value));
    sheetSearch.addEventListener("input", () => onQuery(sheetSearch.value));
    search.addEventListener("keydown", onKey);
    sheetSearch.addEventListener("keydown", onKey);
    clear.addEventListener("click", () => {
        options.forEach((option) => setChecked(option, false));
        draw();
    });
    done.addEventListener("click", () => closeList(true));
    close.addEventListener("click", () => closeList(true));
    // Leaving the dropdown (click or Tab elsewhere) closes the desktop list.
    element.addEventListener("focusout", (event) => {
        const next = event.relatedTarget as Node | null;
        if (sheet || (next && element.contains(next))) return;
        closeList();
    });
    if (typeof document !== "undefined") {
        document.addEventListener("mousedown", (event) => {
            if (open && !sheet && !element.contains(event.target as Node)) closeList();
        });
    }
    // Keep the chips right when something else ticks a box (a URL prefill).
    store.addEventListener("change", () => draw());

    draw();
    return {element, elementTypeClass};
}
