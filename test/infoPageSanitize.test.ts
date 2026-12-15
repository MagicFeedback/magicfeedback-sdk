import {describe, expect, test} from "@jest/globals";
import {renderQuestions, renderStartMessage} from "../src/services/questions.service";
import {NativeQuestion} from "../src/models/types";

// DD-1106: author HTML is sanitized before it reaches the DOM.
const viaInfoPage = (html: string): HTMLElement => {
    const question = {
        id: "q-info", ref: "info", type: "INFO_PAGE", title: "Intro", require: false,
        assets: {placeholder: html},
    } as unknown as NativeQuestion;
    const [el] = renderQuestions([question], "standard", "en", {customIcons: false} as any);
    return el.querySelector(".magicfeedback-info-message") as HTMLElement;
};
const viaStartMessage = (html: string): HTMLElement =>
    renderStartMessage(html).querySelector(".magicfeedback-start-message") as HTMLElement;

const renderers: Array<[string, (html: string) => HTMLElement]> = [
    ["renderInfoPage", viaInfoPage],
    ["renderStartMessage", viaStartMessage],
];

describe.each(renderers)("%s sanitizes author HTML", (_name, render) => {
    test.each([
        "https://www.youtube.com/embed/abc123",
        "https://www.youtube-nocookie.com/embed/abc123",
        "https://player.vimeo.com/video/123",
    ])("keeps iframe %s", (src) => {
        const el = render(`<p>x</p><iframe src="${src}" allowfullscreen></iframe>`);
        expect(el.querySelector("iframe")?.getAttribute("src")).toBe(src);
    });

    test("keeps video and source with https src", () => {
        const el = render('<video src="https://cdn.example.com/a.mp4" controls></video>'
            + '<video controls><source src="https://cdn.example.com/b.mp4"></video>');
        expect(el.querySelectorAll("video")[0].getAttribute("src")).toBe("https://cdn.example.com/a.mp4");
        expect(el.querySelector("source")?.getAttribute("src")).toBe("https://cdn.example.com/b.mp4");
    });

    test("removes video src that is not https", () => {
        const el = render('<video src="http://cdn.example.com/a.mp4"></video>');
        expect(el.querySelector("video")?.hasAttribute("src")).toBe(false);
    });

    test("removes iframe from another host", () => {
        expect(render('<iframe src="https://example.com/embed/x"></iframe>').querySelector("iframe")).toBeNull();
    });

    test("removes http YouTube iframe", () => {
        expect(render('<iframe src="http://www.youtube.com/embed/x"></iframe>').querySelector("iframe")).toBeNull();
    });

    test("strips onerror", () => {
        const img = render("<img src=x onerror=alert(1)>").querySelector("img");
        expect(img?.hasAttribute("onerror")).toBe(false);
    });

    test("removes javascript: href", () => {
        const a = render('<a href="javascript:alert(1)">x</a>').querySelector("a");
        expect(a?.getAttribute("href") ?? null).toBeNull();
    });

    test("removes script", () => {
        expect(render("<p>a</p><script>alert(1)</script>").querySelector("script")).toBeNull();
    });

    test("keeps target=_blank links and basic formatting", () => {
        const el = render('<a href="https://x.com" target="_blank" rel="noopener">l</a><b>b</b><br>');
        const a = el.querySelector("a");
        expect(a?.getAttribute("target")).toBe("_blank");
        expect(a?.getAttribute("href")).toBe("https://x.com");
        expect(el.querySelector("b")).not.toBeNull();
    });
});
