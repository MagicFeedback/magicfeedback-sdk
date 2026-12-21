import {afterEach, beforeEach, describe, expect, jest, test} from "@jest/globals";

import fetch from "cross-fetch";
import {Log} from "../src/utils/log";
import {getForm, getSessionForm, NETWORK_ERROR} from "../src/services/request.service";

jest.mock("cross-fetch");

// DD-1418: a Get Survey that cannot be read is tried once more, then reported
// as NETWORK_ERROR instead of an empty result ("No data for app <id>").
const mockedFetch = fetch as jest.MockedFunction<typeof fetch>;
const API = "https://api-dev.deepdots.com/";
const log = {log: jest.fn(), err: jest.fn()} as unknown as Log;
const ok = (body: unknown) => ({json: async () => body} as Response);
const notJson = () => ({json: async () => { throw new SyntaxError("Unexpected token <"); }} as unknown as Response);

describe("Get Survey on a bad network", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        mockedFetch.mockReset();
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    const settle = async <T>(promise: Promise<T>) => {
        const caught = promise.then((value) => ({value}), (error: Error) => ({error}));
        await jest.runAllTimersAsync();
        return caught;
    };

    test("a failed request is tried once more and its answer is used", async () => {
        mockedFetch.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok({id: "app"}));

        expect(await settle(getForm(API, "app", "pk", log))).toEqual({value: {id: "app"}});
        expect(mockedFetch).toHaveBeenCalledTimes(2);
    });

    test("two failures end in NETWORK_ERROR", async () => {
        mockedFetch.mockRejectedValue(new TypeError("Failed to fetch"));

        const result = await settle(getForm(API, "app", "pk", log));
        expect((result as {error: Error}).error.message).toBe(NETWORK_ERROR);
        expect(mockedFetch).toHaveBeenCalledTimes(2);
    });

    test("a body that is not JSON (a 502 page) counts as a failure", async () => {
        mockedFetch.mockResolvedValueOnce(notJson()).mockResolvedValueOnce(notJson());

        const result = await settle(getSessionForm(API, "s1", log));
        expect((result as {error: Error}).error.message).toBe(NETWORK_ERROR);
        expect(mockedFetch).toHaveBeenCalledTimes(2);
    });

    test("an API refusal is an answer, not a failure: no retry", async () => {
        const refusal = {error: {message: "{\"reason\":\"LINK_EXPIRED\"}"}};
        mockedFetch.mockResolvedValueOnce(ok(refusal));

        expect(await settle(getForm(API, "app", "pk", log))).toEqual({value: refusal});
        expect(mockedFetch).toHaveBeenCalledTimes(1);
    });

    test("a request that hangs is aborted and tried again", async () => {
        mockedFetch
            .mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
                (init?.signal as AbortSignal).addEventListener("abort", () => reject(new Error("aborted")));
            }))
            .mockResolvedValueOnce(ok({id: "app"}));

        expect(await settle(getForm(API, "app", "pk", log))).toEqual({value: {id: "app"}});
        expect(mockedFetch).toHaveBeenCalledTimes(2);
    });
});
