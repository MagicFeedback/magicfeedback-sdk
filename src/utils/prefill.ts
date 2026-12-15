import {FEEDBACKAPPANSWERTYPE, NativeAnswer, NativeQuestion} from "../models/types";
import {shownValueFor} from "../services/surveyLang";

/**
 * DD-1097: put saved answers back into a page's rendered questions, as the
 * respondent left them, so a resumed survey shows them and Next / Back send
 * them again. Works on elements not attached yet. Answers are in the survey's
 * base language (see toBaseAnswers), the inputs hold the shown labels.
 *
 * Covered: text-like fields, single and multiple choice (dropdown too), Yes/No,
 * ratings, sliders, "other" texts, matrices and point systems. Priority lists,
 * MaxDiff and uploads are left empty: the respondent answers them again.
 */

const TEXT_TYPES: string[] = [
    FEEDBACKAPPANSWERTYPE.TEXT,
    FEEDBACKAPPANSWERTYPE.LONGTEXT,
    FEEDBACKAPPANSWERTYPE.NUMBER,
    FEEDBACKAPPANSWERTYPE.DATE,
    FEEDBACKAPPANSWERTYPE.EMAIL,
    FEEDBACKAPPANSWERTYPE.CONTACT,
    FEEDBACKAPPANSWERTYPE.SELECT,
];

const CHECKED_TYPES: string[] = [
    FEEDBACKAPPANSWERTYPE.RADIO,
    FEEDBACKAPPANSWERTYPE.BOOLEAN,
    FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE,
    FEEDBACKAPPANSWERTYPE.MULTIPLECHOISE_IMAGE,
    FEEDBACKAPPANSWERTYPE.RATING_EMOJI,
    FEEDBACKAPPANSWERTYPE.RATING_NUMBER,
    FEEDBACKAPPANSWERTYPE.RATING_STAR,
    FEEDBACKAPPANSWERTYPE.CONSENT,
];

function inputsOf(elements: HTMLElement[]): HTMLInputElement[] {
    const inputs: HTMLInputElement[] = [];
    elements.forEach((element) => {
        if (element.matches?.(".magicfeedback-input")) inputs.push(element as HTMLInputElement);
        element.querySelectorAll<HTMLInputElement>(".magicfeedback-input").forEach((input) => inputs.push(input));
    });
    return inputs;
}

function setChecked(input: HTMLInputElement, checked: boolean) {
    if (input.checked === checked) return;
    input.checked = checked;
    // The renderers react to change: chips, stars, the "other" field.
    input.dispatchEvent(new Event("change", {bubbles: true}));
}

function setValue(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
}

function parseRows(value: string | undefined): {key: string; value: string[]}[] {
    if (typeof value !== "string") return [];
    try {
        const rows = JSON.parse(value);
        return Array.isArray(rows) ? rows : [];
    } catch {
        return [];
    }
}

/** The saved answers that belong to `questions` (their refs and "other" texts). */
export function answersFor(questions: NativeQuestion[], saved: Map<string, string[]>): NativeAnswer[] {
    const answers: NativeAnswer[] = [];
    questions.forEach((question) => {
        const value = saved.get(question.ref);
        if (value) answers.push({key: question.ref, value});
        const extra = saved.get(`extra-option-${question.ref}`);
        if (extra) answers.push({key: `extra-option-${question.ref}`, value: extra});
    });
    return answers;
}

/** Fill `elements` (one rendered page) with the saved answers of its questions. */
export function prefillPage(elements: HTMLElement[], questions: NativeQuestion[], saved: Map<string, string[]>) {
    const inputs = inputsOf(elements);

    questions.forEach((question) => {
        const values = saved.get(question.ref);
        const extra = saved.get(`extra-option-${question.ref}`);
        const shown = (values ?? []).map((v) => shownValueFor(question, v) ?? v);

        if (values && TEXT_TYPES.includes(question.type)) {
            const input = inputs.find((i) => i.name === question.ref && i.type !== "radio" && i.type !== "checkbox");
            if (input) setValue(input, shown[0] ?? "");
        } else if (values && CHECKED_TYPES.includes(question.type)) {
            inputs
                .filter((i) => i.name === question.ref && (i.type === "radio" || i.type === "checkbox"))
                .forEach((i) => setChecked(i, question.type === FEEDBACKAPPANSWERTYPE.CONSENT
                    ? values[0] === "true"
                    : shown.includes(i.value)));
        } else if (values && question.type === FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX) {
            parseRows(values[0]).forEach((row) => {
                const picked = (Array.isArray(row.value) ? row.value : [row.value])
                    .map((v) => shownValueFor(question, String(v)) ?? String(v));
                inputs
                    .filter((i) => i.name === `${question.ref}-${row.key}`)
                    .forEach((i) => setChecked(i, picked.includes(i.value)));
            });
        } else if (values && question.type === FEEDBACKAPPANSWERTYPE.SLIDER) {
            // The slider's hidden input holds the position; setValue fires the
            // input event the renderer listens to, so the handle moves there.
            const input = inputs.find((i) => i.name === question.ref && i.type === "hidden");
            if (input) setValue(input, shown[0] ?? "");
        } else if (values && question.type === FEEDBACKAPPANSWERTYPE.POINT_SYSTEM) {
            values.forEach((v) => {
                const at = v.lastIndexOf(":");
                if (at === -1) return;
                const label = shownValueFor(question, v.substring(0, at)) ?? v.substring(0, at);
                const input = inputs.find((i) => i.name === question.ref && i.type === "number" && i.id === label);
                if (input) setValue(input, v.substring(at + 1).replace("%", ""));
            });
        }

        if (extra) {
            const input = inputs.find((i) => i.name === `extra-option-${question.ref}`);
            if (input) setValue(input, extra[0] ?? "");
        }
    });
}
