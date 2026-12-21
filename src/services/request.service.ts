import fetch from "cross-fetch";
import modulePackage from "../../package.json";
import {Log} from "../utils/log";
import {endpoints} from "./paths";
import {NativeQuestion} from "../models/types";
import {FormData} from "../models/formData";
import {withLangParam} from "./surveyLang";

export const header = {
    Accept: "application/json",
    "Magicfeedback-Sdk-Version": modulePackage.version,
    "x-magicfeedback-parameters": window.location.search || "",
}

// @ts-ignore
const serializedParams = (params: any) => Object.entries(params).map(
    ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`
).join("&");

export function validateEmail(email: string): boolean {
    const re = /\S+@\S+\.\S+/;
    return re.test(email);
}

/**
 * Get Survey already made by MagicSurvey's bootstrap (MF-3177): it reads the
 * response to pick the frontend version, then leaves it here so the survey
 * does not ask twice. Used once, and only for the very request this SDK would
 * make (same URL, language included, and same link parameters); anything else
 * goes to the network as before.
 */
interface PreloadedInfo {
    url: string;
    parameters: string;
    body: string;
}

export function takePreloadedInfo(requestUrl: string): any | undefined {
    if (typeof window === "undefined") return undefined;
    const holder = window as unknown as {__MAGICFEEDBACK_PRELOADED_INFO__?: PreloadedInfo};
    const preloaded = holder.__MAGICFEEDBACK_PRELOADED_INFO__;
    if (!preloaded || preloaded.url !== requestUrl || preloaded.parameters !== header["x-magicfeedback-parameters"]) {
        return undefined;
    }
    delete holder.__MAGICFEEDBACK_PRELOADED_INFO__;
    try {
        return JSON.parse(preloaded.body);
    } catch {
        return undefined;
    }
}

/**
 * DD-1418: the message of the error `generate()` reports when Get Survey could
 * not be read: no network, a timeout, or a body that is not JSON (a 502 page).
 * An API refusal (JSON with `error`) is an answer, not this.
 */
export const NETWORK_ERROR = "NETWORK_ERROR";
const INFO_ATTEMPTS = 2;
const INFO_RETRY_MS = 1000;
const INFO_TIMEOUT_MS = 15000;

/** Get Survey, tried once more after a failure; throws NETWORK_ERROR when both fail. */
async function readSurveyInfo(requestUrl: string, log: Log): Promise<FormData | any> {
    for (let attempt = 1; ; attempt++) {
        const controller = typeof AbortController === "undefined" ? undefined : new AbortController();
        const timer = controller ? setTimeout(() => controller.abort(), INFO_TIMEOUT_MS) : undefined;
        try {
            const response = await fetch(requestUrl, {
                method: "GET",
                headers: header,
                signal: controller?.signal,
            });
            return await response.json();
        } catch (e) {
            log.err(`Get Survey failed (attempt ${attempt} of ${INFO_ATTEMPTS})`, e);
            if (attempt >= INFO_ATTEMPTS) throw new Error(NETWORK_ERROR);
        } finally {
            if (timer !== undefined) clearTimeout(timer);
        }
        await new Promise((resolve) => setTimeout(resolve, INFO_RETRY_MS));
    }
}

export async function getForm(url: string, appId: string, publicKey: string, log: Log, lang?: string | null): Promise<FormData | any> {
    const requestUrl = withLangParam(url + endpoints.sdk.app_info(appId, publicKey), lang);
    const preloaded = takePreloadedInfo(requestUrl);
    if (preloaded !== undefined) return preloaded;
    return readSurveyInfo(requestUrl, log);
}

export async function getSessionForm(url: string, sessionId: string, log: Log, lang?: string | null): Promise<FormData | any> {
    const requestUrl = withLangParam(url + endpoints.sdk.session(sessionId), lang);
    const preloaded = takePreloadedInfo(requestUrl);
    if (preloaded !== undefined) return preloaded;
    return readSurveyInfo(requestUrl, log);
}

export async function getQuestions(url: string, appId: string, publicKey: string, log: Log, lang?: string | null): Promise<NativeQuestion[]> {
    try {
        const response = await fetch(withLangParam(url + endpoints.sdk.app(appId, publicKey), lang), {
            method: "GET",
            headers: header
        });

        if (response.ok) {
            // Handle success response
            const json = await response.json();
            log.log(`Received questions for app ${appId}`, json);
            return json;
        } else {
            // Handle error response
            log.err(
                `Failed to get questions for app ${appId}:`,
                response.status,
                response.statusText
            );
            throw new Error("[MagicFeedback] Bad response from server");
        }
    } catch (e) {
        log.err(e);
        return [];
    }
}

export async function sendFeedback(url: string, body: any, log: Log): Promise<string> {
    try {
        const response = await fetch(url + endpoints.sdk.feedback, {
            method: "POST",
            headers: {...{"Content-Type": "application/json"}, ...header},
            body: JSON.stringify(body),
        });

        if (response.ok) {
            // Handle success response
            log.log(`Form ${body.integration} submitted successfully!`);
            // You can perform additional actions here if needed
            const responseJson = await response.json();
            return responseJson.sessionId;
        } else {
            // Handle error response
            log.err(
                `Failed to submit form ${body.integration}:`,
                response.status,
                response.statusText
            );
            throw new Error(response.statusText);
        }
    } catch (e) {
        log.err(e);
        return '';
    }
}

export async function getFollowUpQuestion(url: string, body: any, log: Log): Promise<any> {
    try {
        const response = await fetch(url + endpoints.sdk.followUpQuestion, {
            method: "POST",
            headers: {...{"Content-Type": "application/json"}, ...header},
            body: JSON.stringify(body),
        });

        if (response.ok) {
            // Handle success response
            log.log(`Received follow up question for form ${body.integration}`);
            // You can perform additional actions here if needed
            const responseJson = await response.json();
            return responseJson || '';
        } else {
            // Handle error response
            log.err(
                `Failed to get follow up question for form ${body.integration}:`,
                response.status,
                response.statusText
            );
            throw new Error(response.statusText);
        }
    } catch (e) {
        log.err(e);
        return '';
    }
}

/** What GET /sdk/feedback/resume answers (DD-1097). */
export type SavedSession = {
    resumable: boolean;
    reason?: string;
    sessionId?: string;
    savedAt?: string;
    answers?: {key: string; value: string[]}[];
};

/**
 * DD-1097: the answers a saved survey session holds, to continue it. Never
 * throws: anything but a resumable answer (an older API, an error, nothing
 * saved) is null and the survey starts fresh.
 */
export async function getSavedSession(
    url: string,
    params: {integration?: string; publicKey?: string; sessionId?: string; campaignSession?: string},
    log: Log,
): Promise<SavedSession | null> {
    try {
        const query = Object.entries(params)
            .filter(([, value]) => typeof value === "string" && value !== "")
            .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
            .join("&");
        const response = await fetch(`${url}${endpoints.sdk.resume}?${query}`, {
            method: "GET",
            headers: header,
        });
        if (!response.ok) {
            log.log(`No saved answers to resume (${response.status})`);
            return null;
        }
        const json = await response.json();
        if (!json?.resumable || !json.sessionId) {
            log.log(`No saved answers to resume (${json?.reason ?? "none"})`);
            return null;
        }
        return json as SavedSession;
    } catch (e) {
        log.err(e);
        return null;
    }
}
