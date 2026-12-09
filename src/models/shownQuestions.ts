import {FEEDBACKAPPANSWERTYPE, NativeAnswer, NativeQuestion} from "./types";

/**
 * The questions of a page as they are shown now, given the answers so far.
 *
 * A matrix with `assets.rowsFrom` (the ref of an earlier question, DD-1094)
 * only keeps the rows the respondent picked in that question: the rows are the
 * intersection of the matrix's own rows (`options`) and the source answer.
 * With no row left (or no answer to the source) the matrix is not shown at
 * all: it is not required and sends no answer. `optionLabels` (translated
 * rows, aligned with `options`) is filtered by the same positions.
 *
 * The page's own questions are never changed: a filtered matrix is a copy, so
 * going back and changing the source answer filters again from all the rows.
 */
export function shownQuestions(
    questions: NativeQuestion[],
    latestAnswer: (ref: string) => NativeAnswer | undefined
): NativeQuestion[] {
    const shown: NativeQuestion[] = [];
    for (const question of questions) {
        const rowsFrom = rowsSource(question);
        if (!rowsFrom) {
            shown.push(question);
            continue;
        }
        const picked = new Set(answerValues(latestAnswer(rowsFrom)).map(normalize));
        const options: string[] = Array.isArray(question.assets?.options) ? question.assets.options : [];
        const labels: unknown[] | undefined = Array.isArray(question.assets?.optionLabels)
            ? question.assets.optionLabels
            : undefined;
        const keep = options.map((row, i) => picked.has(normalize(row)) ? i : -1).filter((i) => i >= 0);
        if (keep.length === 0) continue;

        shown.push({
            ...question,
            assets: {
                ...question.assets,
                options: keep.map((i) => options[i]),
                ...(labels ? {optionLabels: keep.map((i) => labels[i])} : {}),
            },
        } as NativeQuestion);
    }
    return shown;
}

/** Ref of the question a matrix takes its rows from, if it is set. */
export function rowsSource(question: NativeQuestion): string | null {
    if (question.type !== FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX) return null;
    const ref = (question.assets as { rowsFrom?: unknown } | undefined)?.rowsFrom;
    return typeof ref === "string" && ref.trim() !== "" ? ref : null;
}

function answerValues(answer: NativeAnswer | undefined): string[] {
    if (!answer) return [];
    const value = answer.value as unknown;
    const list = Array.isArray(value) ? value : [value];
    return list.filter((v): v is string => typeof v === "string");
}

const normalize = (value: string) => value.trim().toLowerCase();
