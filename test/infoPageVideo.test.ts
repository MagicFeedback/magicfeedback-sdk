import {describe, expect, test} from "@jest/globals";
import {renderQuestions} from "../src/services/questions.service";
import {NativeQuestion} from "../src/models/types";

// DD-1106: a video embedded in the HTML of an Info page reaches the DOM.
describe("INFO_PAGE with an embedded video", () => {
    test("iframe and video are rendered under .magicfeedback-info-message", () => {
        const placeholder = '<p>Watch this</p>'
            + '<iframe src="https://www.youtube.com/embed/abc123" allowfullscreen></iframe>'
            + '<video src="https://cdn.example.com/a.mp4" controls></video>';
        const question = {
            id: "q-info", ref: "info", type: "INFO_PAGE", title: "Intro", require: false,
            assets: {placeholder},
        } as unknown as NativeQuestion;

        const [el] = renderQuestions([question], "standard", "en", {customIcons: false} as any);
        const message = el.querySelector(".magicfeedback-info-message") as HTMLElement;

        expect(message).not.toBeNull();
        expect(message.querySelector("iframe")?.getAttribute("src")).toBe("https://www.youtube.com/embed/abc123");
        expect(message.querySelector("video")?.getAttribute("src")).toBe("https://cdn.example.com/a.mp4");
    });
});
