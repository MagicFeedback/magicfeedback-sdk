import {NativeAnswer} from "../models/types";

/**
 * DD-1333: the value of a URL parameter of the survey link as an answer-shaped
 * object, so a PARAMETER rule is tested with the same operators as an answer.
 * undefined when the parameter is not in the link or is empty.
 */
export function urlParamAnswer(name: string, search?: string): NativeAnswer | undefined {
    if (!name) return undefined;
    let query = search;
    if (query === undefined) {
        if (typeof window === "undefined" || !window.location) return undefined;
        query = window.location.search;
    }
    const values = new URLSearchParams(query).getAll(name).map((v) => v.trim()).filter((v) => v !== "");
    return values.length ? {key: name, value: values} : undefined;
}
