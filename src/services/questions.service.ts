import {FEEDBACKAPPANSWERTYPE, NativeQuestion} from "../models/types";
import {getQuestionRenderer} from "../render/registry";
import {addSliderOptionalMarker} from "../render/renderSlider";
import {getUrlParam, parseTitle} from "../render/helpers";
import {shownValueFor} from "./surveyLang";
import {autoAdvanceOn} from "../utils/autoAdvance";
import {sanitizeInfoPageHtml} from "../render/infoPageHtml";

const defaultUrl = `https://survey-dev.magicfeedback.io/assets/emojis`;
const titleSizeMap: Record<string, string> = {
    small: "1rem",
    medium: "1.2rem",
    large: "1.5rem",
};

function normalizeStyleTokens(value?: string | string[]): string[] {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
}

function resolveTitleSize(size?: string): string | undefined {
    if (!size) return undefined;
    return titleSizeMap[size] || size;
}

const SUBTITLE_ALIGNS = ["left", "center", "right"];

// Subtitle alignment (assets.subtitleAlign). Left when missing or unknown: set inline
// so a host that centers its content (MagicSurvey's .App) can't center it.
export function resolveSubtitleAlign(align?: string): string {
    return align && SUBTITLE_ALIGNS.includes(align) ? align : "left";
}

function applyInfoPageTitleStyles(label: HTMLElement, question: NativeQuestion): void {
    if (question.type !== "INFO_PAGE") return;

    const {assets} = question;
    const titleSize = resolveTitleSize(assets?.titleSize);
    const titleStyle = normalizeStyleTokens(assets?.titleStyle);

    if (titleSize) {
        label.style.setProperty("font-size", titleSize, "important");
    }

    if (assets?.titleAlign) {
        label.style.setProperty("width", "100%", "important");
        label.style.setProperty("align-self", "stretch", "important");
        label.style.setProperty("text-align", assets.titleAlign, "important");
    }

    if (titleStyle.includes("italic")) {
        label.style.setProperty("font-style", "italic", "important");
    }
    if (titleStyle.includes("bold")) {
        label.style.setProperty("font-weight", "bold", "important");
    }
    if (titleStyle.includes("underline")) {
        label.style.setProperty("text-decoration", "underline", "important");
    }
}

export function renderQuestions(
    appQuestions: NativeQuestion[],
    format: string = "standard",
    language: string = "en",
    product: any = {customIcons: false},
    send?: () => void
): HTMLElement[] {
    if (!appQuestions) throw new Error("[MagicFeedback] No questions provided");
    const questions: HTMLElement[] = [];
    const {customIcons, id} = product;

    appQuestions.forEach((question) => {

        if (question?.questionType?.conf?.length > 0) {
            let elementContainer: HTMLElement = document.createElement("div");
            elementContainer.classList.add("magicfeedback-div");

            const label = document.createElement("label");
            label.setAttribute("for", `magicfeedback-${question.id}`);
            label.textContent = parseTitle(question.title, language);
            label.classList.add("magicfeedback-label");
            elementContainer.appendChild(label);

            question.questionType.conf.forEach((conf: any) => {
                conf.ref = question.ref
                if (question.assets[conf.id]) {
                    conf.assets = {
                        placeholder: question.assets[conf.id],
                    }
                }
            });
            const elements = renderQuestions(question.questionType.conf, format, language, product, send);
            elements.forEach((element) => {
                elementContainer.appendChild(element);
            });
            questions.push(elementContainer);
        } else {
            // Create a container for each question
            const url = `${defaultUrl}${customIcons ? `/${id}` : ''}`;
            const elementContainer = renderContainer(question, format, language, url, appQuestions.length === 1 ? send : undefined, id);
            questions.push(elementContainer);
        }
    });

    return questions;
}


function renderContainer(
    question: NativeQuestion,
    format: string,
    language: string,
    url: string,
    send?: () => void,
    productId?: string,
): HTMLElement {
    let {
        id,
        title,
        type,
        ref,
        require,
        //external_id,
        defaultValue,
        // questionType,
        assets
    } = question;

    let element: HTMLElement;
    let elementTypeClass: string;
    let elementNode: HTMLElement;

    let elementContainer: HTMLElement = document.createElement("div");
    elementContainer.classList.add("magicfeedback-div");

    const isPhone = window.innerWidth < 600;

    const placeholderText = format === 'slim' ? parseTitle(title, language) : assets?.placeholder

    // Look if exist the value in a query param with the ref like a key.
    // Prefills are written in the survey's default language; match the shown label.
    const urlParamValue = shownValueFor(question, getUrlParam(ref));

    const maxCharacters = assets?.maxCharacters || 0

    // assets.autoAdvance === false: picking an option doesn't send the page.
    // Enter in a TEXT field is the visitor asking to send, so it keeps `send`.
    const autoSend = assets?.autoAdvance === false ? undefined : send;
    const randomPosition = assets?.randomPosition === undefined ? false : assets?.randomPosition;
    const direction = assets?.direction || "row";
    const order = assets?.order || "ltr";

    const renderer = getQuestionRenderer(type);
    if (renderer) {
        const result = renderer({
            question,
            format,
            language,
            url,
            send: type === FEEDBACKAPPANSWERTYPE.TEXT ? send : autoSend,
            isPhone,
            urlParamValue,
            placeholderText,
            maxCharacters,
            randomPosition,
            direction,
            order,
            productId,
        });
        element = result.element;
        elementTypeClass = result.elementTypeClass;
        elementNode = result.container || result.element;
    } else {
            return elementContainer;
    }

    element.id = `magicfeedback-${id}`;
    element.setAttribute("name", ref);
    element.classList.add(elementTypeClass);

    if (defaultValue !== undefined || urlParamValue !== null) {
        (element as HTMLInputElement).value = urlParamValue || defaultValue;
    }

    // RADIO/MULTIPLECHOICE and the UPLOAD types return a container element that
    // holds the real inputs internally, so the wrapper itself must not become a
    // ".magicfeedback-input" (that class + `required` are set on the inner input).
    if (!["RADIO", "MULTIPLECHOICE", "UPLOAD_IMAGE", "UPLOAD_FILE"].includes(type)) {
        element.classList.add("magicfeedback-input");
        (element as HTMLInputElement).required = require;
    }

    // Add the label and input element to the form
    const label = document.createElement("label");
    label.setAttribute("for", `magicfeedback-${id}`);
    label.textContent = parseTitle(title, language);
    label.classList.add("magicfeedback-label");
    applyInfoPageTitleStyles(label, question);
    if (type === FEEDBACKAPPANSWERTYPE.SLIDER && !require) addSliderOptionalMarker(label, language);

    const subLabel = document.createElement("label");
    subLabel.textContent = parseTitle(assets?.subtitle, language);
    subLabel.classList.add("magicfeedback-sublabel");
    subLabel.style.setProperty("text-align", resolveSubtitleAlign(assets?.subtitleAlign));

    if (assets?.subtitleStyle?.includes('italic')) {
        subLabel.style.fontStyle = "italic";
    }
    if (assets?.subtitleStyle?.includes('bold')) {
        subLabel.style.fontWeight = "bold";
    }
    if (assets?.subtitleStyle?.includes('underline')) {
        subLabel.style.textDecoration = "underline";
    }


    if (["CONSENT"].includes(type)) {
        elementContainer.classList.add("magicfeedback-consent-container");
        elementContainer.appendChild(element);
        elementContainer.appendChild(label);
        if (assets?.subtitle) elementContainer.appendChild(subLabel);
    } else {
        if (format !== 'slim') {

            elementContainer.appendChild(label);
            if (assets?.subtitle) elementContainer.appendChild(subLabel);

            if (assets?.general !== undefined && assets?.general !== "") {
                // Add a image to the form
                const image = document.createElement("img");
                image.src = assets?.general;
                image.classList.add("magicfeedback-image");
                // Add a max default width to the image
                image.style.maxWidth = "auto";
                image.style.height = "400px";
                image.style.margin = "10px 0";

                elementContainer.appendChild(image);
            }
        }

        if (type === "LONGTEXT" && maxCharacters > 0) {
            const counter = document.createElement("div");
            counter.classList.add("magicfeedback-counter");
            counter.textContent = `${(element as HTMLTextAreaElement).value.length}/${maxCharacters}`
            counter.style.textAlign = "end";
            counter.style.fontSize = "15px";
            counter.style.marginTop = "5px";
            element.addEventListener("input", () => {
                counter.textContent = `${(element as HTMLTextAreaElement).value.length}/${maxCharacters}`;
            });

            elementContainer.appendChild(element);
            elementContainer.appendChild(counter);

            if (assets?.extraOption && assets?.extraOptionText) {
                const skipContainer = document.createElement("div");
                skipContainer.classList.add("magicfeedback-skip-container");
                skipContainer.classList.add(`magicfeedback-checkbox-container`);
                skipContainer.style.display = "flex";
                skipContainer.style.justifyContent = "flex-start";
                // Option to skip the question checkbox
                const skipButton = document.createElement("input");
                skipButton.classList.add("magicfeedback-skip");
                skipButton.type = "checkbox";
                skipButton.id = `skip-${ref}`;
                skipButton.name = ref;
                skipButton.value = '-';
                skipButton.style.cursor = "pointer";

                const skipLabel = document.createElement("label");
                skipLabel.htmlFor = `skip-${ref}`;
                skipLabel.textContent = assets?.extraOptionText;
                skipLabel.style.fontSize = "15px";
                skipLabel.style.cursor = "pointer";
                skipLabel.style.margin = "0 5px";

                skipButton.addEventListener("click", () => {
                    (element as HTMLTextAreaElement).value = '-'
                });
                autoAdvanceOn(skipButton, autoSend, "click");

                skipContainer.appendChild(skipButton);
                skipContainer.appendChild(skipLabel);

                elementContainer.appendChild(skipContainer);
            }

        } else {
            elementContainer.appendChild(elementNode);
        }
    }

    return elementContainer;
}

export function renderActions(identity: string = '',
                              backAction: () => void,
                              sendButtonText: string = "Submit",
                              backButtonText: string = "Back",
                              nextButtonText: string = "Next"
): HTMLElement {
    const actionContainer = document.createElement("div");
    actionContainer.classList.add("magicfeedback-action-container");

    // Create a submit button if specified in options
    const submitButton = document.createElement("button");
    submitButton.id = "magicfeedback-submit";
    submitButton.type = "submit";
    submitButton.classList.add("magicfeedback-submit");
    submitButton.textContent = identity === 'MAGICSURVEY' ? (nextButtonText || "Next") : (sendButtonText || "Submit")

    // Create a back button
    const backButton = document.createElement("button");
    backButton.id = "magicfeedback-back";
    backButton.type = "button";
    backButton.classList.add("magicfeedback-back");
    backButton.textContent = backButtonText || "Back";
    backButton.addEventListener("click", backAction);

    backButton.addEventListener("click", () => {
        submitButton.removeAttribute("disabled");
    })

    if (identity === 'MAGICSURVEY') {
        actionContainer.appendChild(backButton);
    }

    actionContainer.appendChild(submitButton);

    return actionContainer;
}

export function renderError(error: string): HTMLElement {
    const errorElement = document.createElement("div");
    errorElement.classList.add("magicfeedback-error");
    errorElement.textContent = error;
    return errorElement;
}

export function renderSuccess(success: string): HTMLElement {
    const successElement = document.createElement("div");
    successElement.classList.add("magicfeedback-success");
    successElement.textContent = success;
    return successElement;
}

export function renderStartMessage(
    startMessage: string,
    addButton: boolean = false,
    startButtonText: string = "Go!",
    startEvent: () => void = () => {
    },
): HTMLElement {
    const startMessageContainer = document.createElement("div");
    startMessageContainer.classList.add("magicfeedback-start-message-container");

    const startMessageElement = document.createElement("div");
    startMessageElement.classList.add("magicfeedback-start-message");
    startMessageElement.innerHTML = sanitizeInfoPageHtml(startMessage);

    startMessageContainer.appendChild(startMessageElement);

    if (addButton) {
        const startMessageButton = document.createElement("button");
        startMessageButton.id = "magicfeedback-start-message-button";
        startMessageButton.classList.add("magicfeedback-start-message-button");
        startMessageButton.textContent = startButtonText;

        startMessageButton.addEventListener("click", () => startEvent());
        startMessageContainer.appendChild(startMessageButton);
    }

    return startMessageContainer;
}
