import {t} from "../services/i18n";
import {copyTheme} from "./containerHelpers";

/** An image taller than this many times its width gets a capped preview + full-size viewer (DD-1109). */
export const TALL_IMAGE_RATIO = 1.5;

const ICON_EXPAND = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12"/></svg>';

export function isTallImage(width: number, height: number): boolean {
    return width > 0 && height / width > TALL_IMAGE_RATIO;
}

function openViewer(src: string, alt: string, language: string, opener: HTMLElement) {
    const overlay = document.createElement("div");
    overlay.classList.add("magicfeedback-image-viewer");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");

    const scroller = document.createElement("div");
    scroller.classList.add("magicfeedback-image-viewer-scroll");
    const full = document.createElement("img");
    full.src = src;
    full.alt = alt;
    full.classList.add("magicfeedback-image-viewer-img");
    scroller.appendChild(full);

    const close = document.createElement("button");
    close.type = "button";
    close.classList.add("magicfeedback-image-viewer-close");
    const label = t(language, "image.close");
    close.setAttribute("aria-label", label);
    close.innerHTML = ICON_X;
    close.appendChild(document.createTextNode(label));

    const dismiss = () => {
        document.removeEventListener("keydown", onKey, true);
        overlay.remove();
        opener.focus?.();
    };
    const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
            e.stopPropagation();
            dismiss();
        }
    };
    close.addEventListener("click", dismiss);
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) dismiss();
    });
    document.addEventListener("keydown", onKey, true);

    overlay.appendChild(close);
    overlay.appendChild(scroller);
    // The viewer leaves the survey container, so carry its palette (dark mode, brand color) over.
    copyTheme(opener.closest(".magicfeedback-container, .magicfeedback-preview"), overlay);
    document.body.appendChild(overlay);
    close.focus();
}

/**
 * The image of a question, shown above its title. A normal image shows whole
 * (CSS caps it at 60% of the screen height). A tall one (a long screenshot)
 * becomes a capped, fading preview with a "Tap to see full image" button that
 * opens a scrollable full-size viewer. The ratio is read when the image loads.
 */
export function renderQuestionImage(src: string, language: string): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.classList.add("magicfeedback-image-wrapper");

    const image = document.createElement("img");
    image.src = src;
    image.alt = "";
    image.classList.add("magicfeedback-image");
    wrapper.appendChild(image);

    const makeTall = () => {
        if (!isTallImage(image.naturalWidth, image.naturalHeight)) return;
        if (wrapper.classList.contains("magicfeedback-image-tall")) return;
        wrapper.classList.add("magicfeedback-image-tall");
        const button = document.createElement("button");
        button.type = "button";
        button.classList.add("magicfeedback-image-expand");
        button.innerHTML = ICON_EXPAND;
        button.appendChild(document.createTextNode(t(language, "image.viewFull")));
        button.addEventListener("click", () => openViewer(src, image.alt, language, button));
        wrapper.appendChild(button);
    };
    if (image.complete && image.naturalWidth > 0) makeTall();
    else image.addEventListener("load", makeTall);

    return wrapper;
}
