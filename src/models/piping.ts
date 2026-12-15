import {NativeAnswer, NativeQuestion} from "./types";
import {shownValueFor} from "../services/surveyLang";

/**
 * Piping (DD-1111): show an earlier answer inside a later question's title and
 * description. `{{q3}}` becomes the answer to the question with ref `q3`;
 * `{{q3|your choice}}` uses the text after `|` when there is no answer.
 *
 * Only earlier pages are known when a page is built, so a ref answered on the
 * same page (or later) counts as unanswered. The text is always set with
 * `textContent`, so an answer can never inject HTML.
 */

const TOKEN = /\{\{\s*([^{}|]*?)\s*(?:\|([^{}]*))?\}\}/g;

/** Replace every `{{ref}}` / `{{ref|fallback}}` of `text`. No answer: the fallback, or ''. */
export function pipeText(text: string, lookup: (ref: string) => string | undefined): string {
    if (typeof text !== "string" || !text.includes("{{")) return text;
    return text.replace(TOKEN, (_match, ref: string, fallback?: string) => {
        const found = ref ? lookup(ref) : undefined;
        if (found !== undefined && found.trim() !== "") return found;
        return fallback !== undefined ? fallback.trim() : "";
    });
}

/** Label of one stored (base-language) option in the language the survey is shown in. */
function optionText(question: NativeQuestion, value: string): string {
    const shown = shownValueFor(question, value);
    if (shown !== null && shown !== value) return shown;

    // Translated labels aligned with `assets.options` (same convention as matrix rows).
    const options = (question.assets as { options?: unknown })?.options;
    const labels = (question.assets as { optionLabels?: unknown })?.optionLabels;
    if (Array.isArray(options) && Array.isArray(labels)) {
        const i = options.indexOf(value);
        const label = i >= 0 ? labels[i] : undefined;
        if (typeof label === "string" && label.trim() !== "") return label;
    }
    return value;
}

/**
 * Display text of `answer` to `question`: the shown label of each chosen
 * option (several joined with ", "), or the value itself for ratings, numbers
 * and open text. Undefined when there is nothing to show.
 */
export function answerDisplayText(question: NativeQuestion | undefined, answer: NativeAnswer | undefined): string | undefined {
    if (!question || !answer) return undefined;
    const raw: unknown[] = Array.isArray(answer.value) ? answer.value : [answer.value];
    const parts = raw
        .map((v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined))
        .filter((v): v is string => v !== undefined && v.trim() !== "")
        .map((v) => optionText(question, v));
    return parts.length > 0 ? parts.join(", ") : undefined;
}

const pipeValue = (value: unknown, lookup: (ref: string) => string | undefined): unknown => {
    if (typeof value === "string") return pipeText(value, lookup);
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeof v === "string" ? pipeText(v, lookup) : v]));
    }
    return value;
};

const hasToken = (value: unknown): boolean =>
    typeof value === "string"
        ? value.includes("{{")
        : !!value && typeof value === "object" && Object.values(value).some((v) => typeof v === "string" && v.includes("{{"));

/**
 * The questions with `{{ref}}` tokens of their title and description
 * (`assets.subtitle`) replaced. Questions without tokens come back as the same
 * object; the others as copies, so the survey's own questions never change and
 * going back and answering differently pipes again from the original text.
 * A multi-language title / description is piped in every language.
 */
export function pipeQuestions(
    questions: NativeQuestion[],
    lookup: (ref: string) => string | undefined
): NativeQuestion[] {
    return questions.map((question) => {
        const title = question.title as unknown;
        const subtitle = question.assets?.subtitle as unknown;
        if (!hasToken(title) && !hasToken(subtitle)) return question;
        return {
            ...question,
            title: pipeValue(title, lookup),
            assets: hasToken(subtitle)
                ? {...question.assets, subtitle: pipeValue(subtitle, lookup)}
                : question.assets,
        } as NativeQuestion;
    });
}
