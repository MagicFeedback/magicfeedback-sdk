import {agentFormOptions, FEEDBACKAPPANSWERTYPE, FollowUpPreviousAnswer, FollowUpUpcomingQuestion, generateFormOptions, MaxDiffSet, NativeAnswer, NativeFeedback, NativeQuestion, PreviewPageInput, ResumedSurvey, SaveForLaterResult} from "./types";
import {AgentForm} from "./agentForm";

import {Config} from "./config";
import {Log} from "../utils/log";
import {getFollowUpQuestion, getForm, getSavedSession, getSessionForm, sendFeedback, validateEmail} from "../services/request.service";
import {FormData} from "./formData";
import {responseSeed, setActiveSeed, shufflePagePositions, clearResponseSeed} from "../utils/shuffle";
import {renderActions, renderQuestions, renderStartMessage, renderSuccess} from "../services/questions.service";
import {awaitUploadReady, getUploadValues} from "../render/uploadHelpers";
import {applyColorMode, applyDirection, applyPrimaryColor, generateContainer} from "../render/containerHelpers";
import {scrapeInputs} from "../services/answerScrape";
import {PageGraph} from "./pageGraphs";
import {Page} from "./page";
import {ConditionType, isParameterShowRule, OperatorType, PageRoute, TransitionType} from "./pageRoute";
import {History} from "./History";
import {PageNode} from "./pageNode";
import {shownQuestions} from "./shownQuestions";
import {t} from "../services/i18n";
import {pipeQuestions, answerDisplayText} from "./piping";
import {detectSurveyLang, toBaseAnswers} from "../services/surveyLang";
import {armGhostTapGuard} from "../utils/ghostTapGuard";
import {focusFirstTextQuestion} from "../utils/autofocus";
import {answeredInput, autoAdvanceRequested, cancelAutoAdvance} from "../utils/autoAdvance";
import {mountScorePicker} from "../render/scoreSummary";
import {SubmitError} from "../services/submitErrors";
import {routeValuesFor} from "../utils/booleanAnswer";
import {answersFor, prefillPage} from "../utils/prefill";
import {urlParamAnswer} from "../utils/urlParam";

/** DD-1097: metadata key on every row of a survey with "Save for later" on. */
export const SAVE_FOR_LATER_METADATA = "save-for-later";
/** DD-1097: link parameter that reopens a saved session. */
export const RESUME_PARAM = "resume";

/**
 * Questions left out of a follow up's previous answers: nothing the respondent
 * said about the experience (info, files, passwords, contact details) or, for
 * MAX_DIFF, nothing that reads as an answer.
 */
const FOLLOWUP_SKIPPED_PREVIOUS_TYPES: FEEDBACKAPPANSWERTYPE[] = [
    FEEDBACKAPPANSWERTYPE.INFO_PAGE,
    FEEDBACKAPPANSWERTYPE.PASSWORD,
    FEEDBACKAPPANSWERTYPE.EMAIL,
    FEEDBACKAPPANSWERTYPE.CONTACT,
    FEEDBACKAPPANSWERTYPE.UPLOAD_FILE,
    FEEDBACKAPPANSWERTYPE.UPLOAD_IMAGE,
    FEEDBACKAPPANSWERTYPE.MAX_DIFF,
];

/**
 * DD-281: how long the respondent has to stop typing in an open question with
 * follow up before the follow up is asked for, so it is ready on Next.
 */
export const FOLLOWUP_PREFETCH_IDLE_MS = 800;

/** A follow up asked for ahead of Next, for one answer of one question. */
type FollowUpPrefetch = {
    answer: string;
    promise: Promise<NativeQuestion | null>;
    done: boolean;
};

/** The text of an HTML snippet (end screen messages are rich text). */
function htmlToText(html: string | undefined): string {
    if (!html) return "";
    const doc = new DOMParser().parseFromString(html, "text/html");
    return (doc.body.textContent || "").trim();
}

export class Form {
    /**
     * Attributes
     */
        // SDK Config
    private config: Config;
    private readonly log: Log;

    // Form options
    private formOptionsConfig: generateFormOptions;
    private selector: string;

    // Integration attributes
    private readonly appId: string;
    private readonly publicKey: string;
    private readonly url: string;

    // Form completed data
    private formData: FormData | null;
    /** The end screen picked by the FINISH route taken (DD-29); unset = default. */
    private endScreenId: string | undefined;
    private id: string;

    // Language the survey is shown in (multi-language surveys). Unset until
    // the form data is loaded; lang() then falls back to the survey default.
    private activeLang: string | null;
    private readonly feedback: NativeFeedback;

    // Set when the integration turns out to be in AGENT mode and this Form is
    // acting as a thin delegator (see generate()).
    private agentForm: AgentForm | null;

    // Graph
    private graph: PageGraph

    // History of questions diccionary
    private history: History<PageNode>;

    // Count variables
    public progress: number;
    public total: number;
    public completed: boolean;
    public timeToCompleted: number;

    // True while send() is running, so an auto-advance doesn't send again
    private sending: boolean;
    // answer() found an email field whose text is not an email address (send() reports it).
    private invalidEmail = false;

    // `?autoadvance=true` acts on the first page shown only, once per load.
    private urlAutoAdvanceChecked = false;

    // DD-281: follow ups asked for while the respondent types, by question ref
    // (only the last answer of each question is kept), the last answer typed
    // and the pending "stopped typing" timers.
    private readonly followUpPrefetches = new Map<string, FollowUpPrefetch>();
    private readonly followUpLatestAnswer = new Map<string, string>();
    private readonly followUpPrefetchTimers = new Map<string, ReturnType<typeof setTimeout>>();

    // DD-1097: saved answers to reopen the survey with (latest per key), and
    // what was reopened, for onLoadedEvent.
    private savedAnswers: Map<string, string[]> | null = null;
    private resumed: ResumedSurvey | null = null;
    // DD-1188: the score of the link was sent before the welcome message; the
    // walk back in is not a reopened survey, so no "Welcome back" is reported.
    private urlScoreSent = false;
    // DD-1372: the score of the link is saved and shown as a summary; this is
    // the save in flight, so "Next" waits for it and stays on the same session.
    private scoreSavePending: Promise<void> | null = null;
    /** DD-1372: the score of the link, shown with a drop down on the next page. */
    private urlScore: {ref: string; value: string; min: number; max: number; labels: Record<string, string>; page: PageNode; shown: boolean} | null = null;

    /**
     *
     * @param config
     * @param appId
     * @param publicKey
     * @param profile
     * @param metadata
     */
    constructor(config: Config, appId: string, publicKey?: string, profile?: NativeAnswer[], metadata?: NativeAnswer[]) {
        // SDK Config
        this.config = config;
        this.log = new Log(config);

        // Form options
        // Button texts and flow messages are deliberately left unset: when the
        // integrator does not override them they are resolved per render from
        // the integration language (see `lang()` / t()).
        this.formOptionsConfig = {
            addButton: true,
            addSuccessScreen: true,
            getMetaData: true,
            customMetaData: [],
            questionFormat: "standard",
        };

        this.selector = "";

        // Attributes
        this.appId = appId;
        this.publicKey = publicKey || '';
        this.url = config.get("url") as string;

        // Form completed data
        this.id = "";
        this.formData = null;
        this.activeLang = null;
        // if (this.publicKey !== '') this.getDataFromStorage();
        this.feedback = {
            text: "",
            answers: [],
            profile: profile ?? [],
            metrics: [],
            metadata: metadata ?? [],
        };

        this.history = new History<PageNode>();

        this.agentForm = null;

        this.graph = new PageGraph([]);

        // Count variables
        this.progress = 0;
        this.total = 0;
        this.completed = false;
        this.sending = false;
        this.timeToCompleted = 0;
    }

    /**
     * Get data from the local storage, if the data is older than 24 hours, get the data from the server
     * @private

     private getDataFromStorage() {
     const localForm = localStorage.getItem(`magicfeedback-${this.appId}`);

     if (localForm && new Date(JSON.parse(localForm).savedAt) < new Date(new Date().getTime() + 60 * 60 * 24 * 1000)) {
     this.formData = JSON.parse(localForm);
     getForm(this.url, this.appId, this.publicKey, this.log).then((form: FormData | null) => {
     if (form?.updatedAt && this.formData?.savedAt && form?.updatedAt > this.formData?.savedAt) {
     // console.log("Form updated");
     this.formData = form;
     this.formData.savedAt = new Date();

     localStorage.setItem(`magicfeedback-${this.appId}`, JSON.stringify(this.formData));

     if (this.formData.questions === undefined || !this.formData.questions) throw new Error(`No questions for app ${this.appId}`);

     if (!this.formData.pages || this.formData.pages?.length === 0) this.formatPages();
     this.formData.questions?.sort((a, b) => a.position - b.position);
     // Clear pages without questions
     this.formData.pages = this.formData.pages.filter((page) => page.integrationQuestions?.length > 0);

     // Create the form from the JSON
     this.formData.style?.startMessage ?
     this.generateWelcomeMessage(this.formData.style.startMessage) :
     this.startForm();
     }
     });
     }
     }
     **/
    /**
     * Generate
     * @param selector
     * @param options
     */
    public async generate(selector: string, options: generateFormOptions) {
        // Check options, and set default values if this is not defined
        try {
            // Set the options
            this.formOptionsConfig = {...this.formOptionsConfig, ...options};
            this.selector = selector;
            let resData: any = this.formData;

            // Explicit option, then init({lang}), then the browser/device language.
            const requestedLang = detectSurveyLang(options?.lang || this.config.get<string>("lang"));

            if (this.formData === undefined || !this.formData)
                resData = this.publicKey !== '' ?
                    await getForm(this.url, this.appId, this.publicKey, this.log, requestedLang) :
                    await getSessionForm(this.url, this.appId, this.log, requestedLang);

            if (resData === undefined || !resData) throw new Error(`No data for app ${this.appId}`);

            if (resData.error?.message) throw new Error(resData.error.message);

            // AGENT integrations have no upfront question list and must never
            // POST to /sdk/feedback, so hand the flow over BEFORE the static
            // spine runs — the ACTIVE filtering, formatPages(), and above all
            // the localStorage write below, which would poison a later static
            // load of the same id.
            if (resData.mode === 'AGENT') {
                this.agentForm = new AgentForm(this.config, this.appId, this.publicKey);
                this.agentForm.applyIntegrationContext(resData);
                await this.agentForm.generate(selector, options as agentFormOptions);
                return;
            }

            // Clear questions without status ACTIVE
            resData.questions = resData.questions?.filter((q: NativeQuestion) => q.status === 'ACTIVE') || [];
            resData.pages = resData.pages?.filter((p: Page) => p.status === 'ACTIVE') || [];
            resData.pages?.forEach((p: Page) => p.integrationQuestions = p.integrationQuestions?.filter((q: NativeQuestion) => q.status === 'ACTIVE')) || [];


            this.formData = resData as FormData;
            this.activeLang = this.resolveActiveLang(requestedLang);

            if (!this.formData.savedAt) {
                // Save formData in the localstorage to use it in the future.
                // Guarded: Safari private mode and partitioned third-party
                // iframes throw on access, and a survey must not die because
                // the cache could not be written.
                this.formData.savedAt = new Date();
                try {
                    localStorage.setItem(`magicfeedback-${this.appId}-${this.lang()}`, JSON.stringify(this.formData));
                } catch (e) {
                    this.log.log("Could not cache the form data", e);
                }
            }

            if (this.formData.questions === undefined || !this.formData.questions) throw new Error(`No questions for app ${this.appId}`);

            if (!this.formData.pages || this.formData.pages?.length === 0) this.formatPages();
            this.formData.questions?.sort((a, b) => a.position - b.position);
            // Clear pages without questions
            this.formData.pages = this.formData.pages.filter((page) => page.integrationQuestions?.length > 0);

            if (this.formOptionsConfig.getMetaData) this.getMetaData();

            // DD-1097: every row of the session says it can be resumed, and a
            // saved session of this survey is reopened where it was left.
            if (this.saveForLaterOn()) {
                this.feedback.metadata.push({key: SAVE_FOR_LATER_METADATA, value: ["on"]});
                await this.loadSavedSession();
            }

            // If this.formData.product.originAllowed exists, check if the current domain is in the list
            // EJ originAllowed :["*", "survey.99thstudio.com"]
            // "*" means that: all domains from deepdots.com are allowed
            // if is development, dont check the origin


            /* if (this.config.get('env') !== 'dev' && this.formData.product.originAllowed && this.formData.product.originAllowed.length > 0) {
                const domain = window.location.hostname;
                const allowed = this.formData.product.originAllowed.find((d: string) => d === domain || (d === '*' && domain.endsWith('.deepdots.com') || d === '*' && domain.endsWith('.magicfeedback.io')));
                if (!allowed) throw new Error(`Domain not allowed`);
            } */

            // A reopened survey goes straight back to its questions.
            if (this.formData.style?.startMessage && !this.savedAnswers) {
                await this.sendUrlScoreBehindWelcome();
                await this.generateWelcomeMessage(this.formData.style.startMessage);
            } else {
                this.generateForm("open");
            }

        } catch (e) {
            this.log.err(e);

            if (this.formOptionsConfig.onLoadedEvent) {
                await this.formOptionsConfig.onLoadedEvent({
                    loading: false,
                    error: e,
                });
            }

            return;
        }
    }

    /**
     * Preview a single page in the survey creator without fetching from the API
     * and without persisting answers to /feedback. The caller provides the page
     * (with its questions) and minimal context (lang, product, identity). Followup
     * API calls and same UI behavior are preserved (dryRun is enabled internally),
     * so the page renders and behaves exactly as in production except no answers
     * are sent to /feedback.
     *
     * @param selector container element id where the preview will be rendered
     * @param input page + context to render
     * @param options form rendering options (buttons, callbacks, etc.)
     */
    public async previewPage(
        selector: string,
        input: PreviewPageInput,
        options: generateFormOptions = {}
    ): Promise<void> {
        try {
            if (!input || !input.page) throw new Error("[MagicFeedback] No page provided for preview");
            if (!input.page.integrationQuestions || input.page.integrationQuestions.length === 0) {
                throw new Error("[MagicFeedback] No questions provided for preview");
            }

            // Force dryRun so any submit/followup persistence is skipped.
            this.config.set("dryRun", true);

            // Default options for preview: do not pull metadata from the page URL,
            // since this is a creator preview, not a real submission.
            this.formOptionsConfig = {
                ...this.formOptionsConfig,
                getMetaData: false,
                ...options,
            };
            this.selector = selector;

            // Normalize the page into a Page instance.
            const activeQuestions = (input.page.integrationQuestions || [])
                .filter((q: NativeQuestion) => !q.status || q.status === 'ACTIVE')
                .sort((a: NativeQuestion, b: NativeQuestion) => a.position - b.position);

            const previewPage = new Page(
                input.page.id ?? '1',
                input.page.position ?? 1,
                input.appId ?? this.appId,
                activeQuestions,
                (input.page.integrationPageRoutes as any) ?? []
            );

            // Build a minimal FormData stub. We cast because we only need a subset
            // of the FormData surface for rendering a single page.
            this.formData = {
                id: input.appId ?? this.appId,
                identity: input.identity ?? 'MAGICFORM',
                lang: [input.lang ?? 'en'],
                product: input.product ?? {customIcons: false},
                style: input.style ?? {},
                questions: activeQuestions,
                pages: [previewPage],
            } as unknown as FormData;

            // Reuse the existing render pipeline. Single-page graph + dryRun keep
            // the behavior identical to production minus the network calls.
            await this.generateForm();
        } catch (e) {
            this.log.err(e);

            if (this.formOptionsConfig.onLoadedEvent) {
                await this.formOptionsConfig.onLoadedEvent({
                    loading: false,
                    error: e,
                });
            }
            return;
        }
    }

    /**
     * Format pages in case of the survey don't have pages
     * @private
     */
    private formatPages() {
        if (!this.formData) return;

        switch (this.formData.identity) {
            case 'MAGICSURVEY':
                // In this case we will create a page for each question
                this.formData.pages = [];
                this.formData.questions?.forEach((question) => {
                    const route: PageRoute = new PageRoute(
                        question.id,
                        question.ref,
                        OperatorType.NOEQUAL,
                        [],
                        TransitionType.PAGE,
                        (question.position + 1).toString(),
                        question.position.toString(),
                    )

                    const page = new Page(
                        question.position.toString(),
                        question.position,
                        this.appId,
                        [question],
                        [route]
                    );

                    this.formData?.pages?.push(page);
                });
                break;
            case 'MAGICFORM':
                // In this case we will create a page with all the questions
                const page = new Page(
                    '1',
                    1,
                    this.appId,
                    this.formData.questions,
                    []
                );
                this.formData.pages = [page];
                break;
        }

    }

    /**
     * Generate container
     * @returns
     */
    private generateContainer(): HTMLElement {
        const container = generateContainer(this.selector, this.appId);

        // Per-integration brand color: formData.style.primaryColor, same
        // config bucket as style.startMessage above. Setting it as a CSS
        // custom property on the container lets every child element that
        // already reads var(--mf-primary) pick it up with no per-component
        // changes. --mf-primary-hover/--mf-primary-light/--mf-primary-border
        // all reference var(--mf-primary) in the stylesheet, but a custom
        // property's var() references resolve once, where it's declared —
        // :root's copies stay locked to the default color and simply
        // inherit down as already-resolved values, ignoring this override,
        // unless they're redeclared here too using the same color-mix
        // formulas so they resolve fresh against the new color.
        const primaryColor = this.formData?.style?.primaryColor;
        if (primaryColor) applyPrimaryColor(container, primaryColor);

        // Dark Style background (or a forced mode) → dark palette (DD-238).
        applyColorMode(container, this.formData?.style, this.formOptionsConfig?.mode);

        // Arabic (and any future RTL language) renders mirrored; everything
        // else is explicitly marked ltr so a container is never left rtl from
        // a previous survey.
        applyDirection(container, this.lang());

        return container;
    }

    /**
     * Generate form
     * @private
     * @returns void
     */
    private async generateForm(trigger: "open" | "navigation" = "open", behindWelcome = false) {
        try {
            if (!this.formData || !this.formData.pages || this.formData.pages.length === 0) {
                throw new Error("No form data");
            }

            // DD-1110: one order per response, for pages and for options.
            const seed = responseSeed(this.appId);
            setActiveSeed(seed);
            shufflePagePositions(this.formData.pages, seed);

            this.graph = new PageGraph(this.formData.pages.sort(
                (a, b) => a.position - b.position
            ));

            // Select and prepare the container
            let container: HTMLElement | null = this.generateContainer()

            // Create the form
            const form = document.createElement("form");
            form.classList.add("magicfeedback-form");
            form.id = "magicfeedback-" + this.appId;
            // Prevent reload on submit
            form.addEventListener("submit", (event) => event.preventDefault());

            // Create the questions container
            const questionContainer = document.createElement("div");
            questionContainer.classList.add("magicfeedback-questions");
            questionContainer.id = "magicfeedback-questions-" + this.appId;

            const page = this.graph.getFirstPage()

            if (!page) throw new Error("No page found");

            this.total = this.graph.findMaxDepth();

            // DD-1111: nothing is answered yet, so tokens show their fallback.
            page.questions = pipeQuestions(page.questions, (ref) => this.pipedAnswerText(ref));

            // Process questions and create in the form
            page.elements = renderQuestions(
                page.questions,
                this.formOptionsConfig.questionFormat,
                this.lang(),
                this.formData?.product,
                () => this.autoSend()
            );

            page.elements?.forEach((element) =>
                questionContainer.appendChild(element));
            form.appendChild(questionContainer);
            armGhostTapGuard(questionContainer);
            this.listenForFollowUpPrefetch(questionContainer);

            // Add the new page to the history
            this.history.enqueue(page);
            // Add the form to the specified container
            container.appendChild(form);

            // DD-1097: a saved survey walks its answered pages again and opens
            // on the first one left to answer.
            if (this.savedAnswers) this.replaySavedPages(questionContainer);
            const current = this.history.back() ?? page;

            // Update the progress
            this.progress = this.total - this.graph.findMaxDepth(current)
            // The Welcome back banner names the question the header shows.
            if (this.resumed) this.resumed.questionNumber = this.progress + 1;

            // Submit button
            if (this.formOptionsConfig.addButton) {
                // Create a container for the buttons
                const actionContainer = renderActions(
                    this.formData?.identity,
                    () => this.back(),
                    this.formOptionsConfig.sendButtonText || t(this.lang(), "action.send"),
                    this.formOptionsConfig.backButtonText || t(this.lang(), "action.back"),
                    this.formOptionsConfig.nextButtonText || t(this.lang(), "action.next"),
                );

                form.appendChild(actionContainer);
                this.syncBackButton();
            }

            if (this.formOptionsConfig.addButton) {
                // Submit event
                form.addEventListener("submit", (event) => {
                    event.preventDefault();
                    this.send()
                });
            }

            // init time to complete in milliseconds
            this.timeToCompleted = Date.now();

            // A Quick answer link sends this page straight away: it stays hidden
            // so the visitor lands on the next one instead of seeing it flash.
            const autoAdvancing = !this.resumed && this.autoAdvanceFromUrl(questionContainer, page);
            if (autoAdvancing) this.urlScore = this.scoreFromUrl(questionContainer, page);
            if (autoAdvancing || behindWelcome) questionContainer.style.visibility = "hidden";

            // Send the data to manage loadings and progress
            if (this.formOptionsConfig.onLoadedEvent) {
                await this.formOptionsConfig.onLoadedEvent({
                    loading: autoAdvancing,
                    autoAdvancing,
                    progress: this.progress,
                    total: this.total,
                    formData: this.formData,
                    lang: this.lang(),
                    formOptionsConfig: this.formOptionsConfig,
                    // DD-1097: set when a saved survey was reopened.
                    ...(this.resumed && !this.urlScoreSent ? {resumed: this.resumed} : {}),
                });
            }
            if (autoAdvancing) {
                await this.autoSend();
                return;
            }
            // Rendered out of sight only to be replaced by the welcome message.
            if (behindWelcome) return;
            this.autofocusAfterRender(trigger);
        } catch (e) {
            this.log.err(e);

            if (this.formOptionsConfig.onLoadedEvent) {
                this.formOptionsConfig.onLoadedEvent({
                    loading: false,
                    error: e,
                });
            }
            return;
        }
    }

    /**
     * `?autoadvance=true` on the link: whether the first page has one question
     * and the URL prefilled it (`?<ref>=<value>`), so it is sent as if the
     * visitor had picked the option. With a welcome message this happens once
     * "Start" is pressed. A value that matches no option, or a page with more
     * questions, is left for the visitor.
     * @private
     */
    private autoAdvanceFromUrl(questionContainer: HTMLElement, page: PageNode): boolean {
        if (this.urlAutoAdvanceChecked) return false;
        this.urlAutoAdvanceChecked = true;
        if (!autoAdvanceRequested() || page.questions.length !== 1) return false;

        return !!answeredInput(questionContainer, page.questions[0].ref);
    }

    /**
     * DD-1372: the survey asks for it (`style.emailScoreSummary`) and the
     * link's auto-advanced page is a number rating: keep its score, so the
     * next page can show it with a drop down to change it.
     * @private
     */
    private scoreFromUrl(questionContainer: HTMLElement, page: PageNode) {
        if (this.formData?.style?.emailScoreSummary !== true) return null;
        const question = page.questions[0];
        if (question?.type !== FEEDBACKAPPANSWERTYPE.RATING_NUMBER) return null;
        const input = answeredInput(questionContainer, question.ref);
        if (!input) return null;
        const min = question.assets?.min !== undefined && question.assets?.min !== null ? Number(question.assets.min) : 1;
        const max = question.assets?.max ? Number(question.assets.max) : 10;
        // The question's own words for its numbers (DD-1108), else its end labels.
        const labels: Record<string, string> = {};
        const perNumber = (question.assets as any)?.numberPlaceholders as Record<string, string> | undefined;
        if (perNumber && Object.keys(perNumber).length) Object.assign(labels, perNumber);
        else {
            if (question.assets?.minPlaceholder) labels[String(min)] = question.assets.minPlaceholder;
            if (question.assets?.maxPlaceholder) labels[String(max)] = question.assets.maxPlaceholder;
        }
        return {ref: question.ref, value: input.value, min, max, labels, page, shown: false};
    }

    /** DD-1372: "You have chosen [N] out of M." on top of the first page after the score. */
    private showUrlScore(form: HTMLElement) {
        const score = this.urlScore;
        if (!score || score.shown) return;
        score.shown = true;
        mountScorePicker({
            container: form,
            ref: score.ref,
            value: score.value,
            min: score.min,
            max: score.max,
            labels: score.labels,
            language: this.lang(),
            onChange: (value) => this.changeUrlScore(value),
        });
    }

    /**
     * DD-1372: a new score from the drop down is saved at once on the same
     * session (the API keeps the latest answer of each question). The rating
     * page remembers the new value, so Back and later conditions see it.
     * DD-1426: the next page follows the new score (see rerouteAfterScoreChange).
     */
    private changeUrlScore(value: string) {
        const score = this.urlScore;
        if (!score) return;
        score.value = value;
        const answer: NativeAnswer = {key: score.ref, value: [value]};
        score.page.setAnswer([answer]);
        score.page.elements?.forEach((element) => {
            element.querySelectorAll<HTMLInputElement>(".magicfeedback-input").forEach((input) => {
                if (input.name === score.ref && input.type === "radio") input.checked = input.value === value;
            });
        });

        const previous = this.scoreSavePending ?? Promise.resolve();
        const save = previous.then(async () => {
            const pageAnswers = this.feedback.answers;
            try {
                this.feedback.answers = [answer];
                const id = await this.pushAnswers(false);
                if (id) {
                    this.id = id;
                    this.rememberSession();
                }
            } catch (e) {
                this.log.err(e);
            } finally {
                this.feedback.answers = pageAnswers;
            }
        });
        this.scoreSavePending = save;
        void save.then(() => {
            if (this.scoreSavePending === save) this.scoreSavePending = null;
        });

        this.rerouteAfterScoreChange(score.page, answer).catch((e) => this.log.err(e));
    }

    /**
     * DD-1426: the page on screen is the one that follows the score page. If
     * the new score routes to another page, swap it, keeping the answers the
     * visitor already typed for the questions both pages share.
     * @private
     */
    private async rerouteAfterScoreChange(scorePage: PageNode, answer: NativeAnswer) {
        const current = this.history.back();
        if (this.sending || !current || current.isFollowup) return;
        if (this.history.get(this.history.size() - 2) !== scorePage) return;

        const next = this.nextShownPage(scorePage, [answer]);
        // The new score would end the survey: keep the page on screen, never submit from here.
        if (!next.page || next.page.id === current.id) return;

        const form = document.getElementById("magicfeedback-questions-" + this.appId);
        if (!form) return;

        // What the visitor typed so far (not sent yet), read with the page's own collector.
        const sentAnswers = this.feedback.answers;
        const wasInvalidEmail = this.invalidEmail;
        const typed = new Map(this.answer().map((a) => [a.key, a.value] as [string, string[]]));
        this.feedback.answers = sentAnswers;
        this.invalidEmail = wasInvalidEmail;

        this.history.rollback();
        if (this.urlScore) this.urlScore.shown = false;
        await this.showPage(form, next.page, typed);
    }

    /**
     * DD-1188: a Quick answer link (`?<ref>=N&autoadvance=true`) stores its
     * score when the page opens, even when a welcome message comes first.
     * The first page is sent out of sight and the welcome message replaces it.
     * "Start" then resumes from the answered page, as a reopened survey does,
     * so the later answers update this same response instead of a new one.
     * @private
     */
    private async sendUrlScoreBehindWelcome() {
        if (!autoAdvanceRequested()) return;
        await this.generateForm("open", true);
        this.history = new History<PageNode>();
        if (!this.id) return;
        this.urlScoreSent = true;
        this.savedAnswers = new Map(this.feedback.answers.map((a) => [a.key, a.value]));
    }

    /**
     * Start form after the welcome message, mainly used in the start message
     * @public
     **/
    public startForm() {
        // Delegated AGENT survey: its introduction opens the AI session.
        if (this.agentForm) {
            this.agentForm.startForm();
            return;
        }
        // Leaving the welcome message: the visitor has just pressed "Start".
        this.generateForm("navigation")
    }

    /**
     * Put the cursor in the first question of the current page when it is a
     * text field. For integrations that show the survey after rendering it
     * (see the `autofocus` option); a field that is not visible yet cannot
     * take the focus. Returns whether the focus moved.
     * @public
     */
    public focusFirstQuestion(): boolean {
        if (typeof document === "undefined") return false;
        return focusFirstTextQuestion(document.getElementById("magicfeedback-questions-" + this.appId));
    }

    /**
     * Applies the `autofocus` option after a page is rendered. Runs after the
     * lifecycle hook on purpose: an integration may keep the questions inert
     * while a page loads and release them in that hook, and an inert field
     * cannot take the focus.
     * @private
     */
    private autofocusAfterRender(trigger: "open" | "navigation") {
        const mode = this.formOptionsConfig.autofocus;
        if (!mode) return;
        if (trigger === "open" && mode !== "always") return;
        this.focusFirstQuestion();
    }

    /**
     * Language the survey is shown in: the SDK's own copy, RTL direction and
     * the `lang` sent with every answer. For a multi-language survey `lang[0]`
     * is only the default, so it is the fallback, not the answer.
     */
    private lang(): string {
        return this.activeLang || (this.formData?.lang && this.formData.lang[0]) || "en";
    }

    /** Public read of the language the survey is shown in. */
    public getLang(): string {
        return this.lang();
    }

    /**
     * Mirror of the API's resolveSurveyLang(): the served language when the API
     * reports it, else the requested one if the survey supports it, else the
     * survey's default.
     */
    private resolveActiveLang(requested: string | null): string | null {
        const supported = this.formData?.lang || [];
        if (this.formData?.servedLang) return this.formData.servedLang;
        if (requested && supported.includes(requested)) return requested;
        return supported[0] || null;
    }

    /**
     * Generate welcome message page if the form has a start message,with a button to start the form
     * @private
     */
    private async generateWelcomeMessage(startMessage: string) {
        try {
            // Select and prepare the container
            const container: HTMLElement | null = this.generateContainer()

            const initialMessage = renderStartMessage(
                startMessage,
                this.formOptionsConfig.addButton,
                this.formOptionsConfig.startButtonText || t(this.lang(), "action.start"),
                () => this.startForm()
            );

            container.appendChild(initialMessage)

            // Send the data to manage loadings and progress
            if (this.formOptionsConfig.onLoadedEvent) {
                await this.formOptionsConfig.onLoadedEvent({
                    loading: false,
                    formData: this.formData,
                    lang: this.lang(),
                });
            }
        } catch (e) {
            this.log.err(e);

            if (this.formOptionsConfig.onLoadedEvent) {
                this.formOptionsConfig.onLoadedEvent({
                    loading: false,
                    error: e,
                });
            }
            return;
        }
    }

    /**
     * Get the metadata from the URL, navigators and others
     * @private
     */

    private getMetaData() {
        if (this.formOptionsConfig.customMetaData) {
            this.feedback.metadata = [...this.feedback.metadata, ...this.formOptionsConfig.customMetaData];
        }
        // Add the navigator url and params from the URL to the metadata
        this.feedback.metadata.push({key: "navigator-url", value: [window.location.href]});
        this.feedback.metadata.push({key: "navigator-origin", value: [window.location.origin]});
        this.feedback.metadata.push({key: "navigator-pathname", value: [window.location.pathname]});
        this.feedback.metadata.push({key: "navigator-search", value: [window.location.search]});

        // Add query params as metadata entries
        const searchParams = new URLSearchParams(window.location.search);
        const queryKeys = Array.from(new Set(searchParams.keys()));
        queryKeys.forEach((key) => {
            const values = searchParams.getAll(key);
            if (values.length > 0) {
                this.feedback.metadata.push({key: `query-${key}`, value: values});
            }
        });

        // Add the navigator metadata
        this.feedback.metadata.push({key: "navigator-user", value: [navigator.userAgent]});
        this.feedback.metadata.push({key: "navigator-language", value: [navigator.language]});
        this.feedback.metadata.push({key: "navigator-platform", value: [navigator.platform]});
        this.feedback.metadata.push({key: "navigator-appVersion", value: [navigator.appVersion]});
        this.feedback.metadata.push({key: "navigator-appName", value: [navigator.appName]});
        this.feedback.metadata.push({key: "navigator-product", value: [navigator.product]});

        // Add the size of the screen
        this.feedback.metadata.push({key: "screen-width", value: [window.screen.width.toString()]});
        this.feedback.metadata.push({key: "screen-height", value: [window.screen.height.toString()]});

        if (this.appId && this.publicKey === '') {
            // Add the session id to the metadata
            this.feedback.metadata.push({key: "MAGICFEEDBACK_SESSION", value: [this.appId]});
        }

    }

    /**
     * Send current answer and verify if its necessary continue with a new question
     * @pubilc
     * @param profile
     * @param metrics
     * @param metadata
     * @param answers Optional answers payload. When provided the SDK skips the
     *                DOM scrape and required-question validation and submits
     *                the supplied answers directly. Use this to drive the
     *                survey from custom UI without rendering the SDK widgets.
     */
    public async send(
        metadata?: NativeAnswer[],
        metrics?: NativeAnswer[],
        profile?: NativeAnswer[],
        answers?: NativeAnswer[]
    ) {
        // Delegated AGENT survey: the agent form owns the turn loop.
        if (this.agentForm) return this.agentForm.next();

        const questionContainer = document.getElementById("magicfeedback-questions-" + this.appId) as HTMLElement;

        // "Next" pressed while a picked option was about to auto-advance
        cancelAutoAdvance(questionContainer);
        this.sending = true;
        // DD-1372: the score of the link is still being saved: wait, so this
        // page goes to the same session.
        if (this.scoreSavePending) await this.scoreSavePending;

        try {
            if (profile) this.feedback.profile = [...this.feedback.profile, ...profile];
            if (metrics) this.feedback.metrics = [...this.feedback.metrics, ...metrics];
            if (metadata) this.feedback.metadata = [...this.feedback.metadata, ...metadata];

            // Programmatic submission path: caller supplies answers, we skip
            // DOM scraping and required-question validation entirely.
            if (answers) {
                this.feedback.answers = [...this.feedback.answers, ...answers];

                if (this.formOptionsConfig.beforeSubmitEvent) {
                    await this.formOptionsConfig.beforeSubmitEvent({
                        loading: true,
                        progress: this.progress,
                        total: this.total
                    });
                }

                const programmaticResponse = await this.pushAnswers(false);
                if (!programmaticResponse) throw new SubmitError("SEND_FAILED", "No response");
                this.id = programmaticResponse;

                if (this.formOptionsConfig.afterSubmitEvent) {
                    await this.formOptionsConfig.afterSubmitEvent({
                        loading: false,
                        progress: this.progress,
                        total: this.total
                    });
                }

                return;
            }

            // Wait for any in-flight file encoding before collecting answers so
            // upload questions include their (base64) contents.
            await awaitUploadReady(questionContainer);

            // Get the survey answers from the answer() function
            this.answer();

            // BEFORE
            if (this.formOptionsConfig.beforeSubmitEvent) {
                await this.formOptionsConfig.beforeSubmitEvent({
                    loading: true,
                    // answer: this.feedback.answers,
                    progress: this.progress,
                    total: this.total
                });
            }

            // An email with a typo made answer() drop the whole page, and then the required
            // check said "No response": the visitor was told to answer a question they had
            // answered. With an optional email the page was even sent without its answers.
            if (this.invalidEmail) throw new SubmitError("INVALID_EMAIL", "Invalid email");

            // Check if the required questions are answered
            const page = this.history.back();
            if (!page) throw new SubmitError("NO_PAGE", "No page found");

            for (const question of page.questions.filter(question => question.require &&
                ![FEEDBACKAPPANSWERTYPE.CONSENT, FEEDBACKAPPANSWERTYPE.INFO_PAGE].includes(question.type as FEEDBACKAPPANSWERTYPE)
            )) {
                const assets = question.assets;
                const ans = this.feedback.answers.filter((a) => a.key.includes(question.ref) && !a.key.includes('extra-option'));

                if (
                    ans.length === 0 ||
                    ans.find((a) => a.value.length === 0)
                ) {
                    this.log.err(`The question ${question.ref} is required`);
                    throw new SubmitError("REQUIRED", "No response");
                }

                if (assets?.minOptions) {
                    let exclusiveAnswers: string[] = [];

                    if (assets?.exclusiveAnswers) {
                        exclusiveAnswers = assets?.exclusiveAnswers
                    }

                    // Check if the question has the minimum number of options selected and the exclusiveAnswers if it exists

                    if (
                        !ans[0].value.find((a) => exclusiveAnswers.includes(a)) &&
                        ans[0].value.length < assets?.minOptions
                    ) {
                        this.log.err(`The question ${question.ref} requires at least ${assets?.minOptions} options`);
                        throw new SubmitError("REQUIRED", "No response");
                    }
                }

                // MAX_DIFF needs both picks on the screen being answered (the
                // answer also carries the screens of earlier pages)
                if (question.type === FEEDBACKAPPANSWERTYPE.MAX_DIFF) {
                    const setIndex = question.assets?.setIndex ?? 1;
                    const current = this.parseMaxDiffAnswer(this.feedback.answers.find(a => a.key === question.ref))
                        .find(set => set.set === setIndex);
                    if (!current?.best || !current?.worst) {
                        this.log.err(`The MaxDiff question ${question.ref} requires the most and the least important`);
                        throw new SubmitError("REQUIRED", "No response");
                    }
                }

                // Validación específica para MULTI_QUESTION_MATRIX (todas las filas deben tener respuesta si es required)
                if (question.type === FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX) {
                    // La respuesta de matriz se guarda agrupada bajo la key exactamente igual a question.ref
                    const matrixAnswer = this.feedback.answers.find(a => a.key === question.ref);
                    if (!matrixAnswer) {
                        this.log.err(`The matrix question ${question.ref} is required`);
                        throw new SubmitError("REQUIRED", "No response");
                    }

                    // Parsear estructura: [{ key: rowKey, value: [...] }, ...]
                    const rows = this.parseMatrixAnswerPre(matrixAnswer);

                    // Si hay definición de filas en assets.options, validar contra esa lista; si no, validar que todas las filas presentes tengan valor
                    const expectedRows: string[] = Array.isArray(assets?.options) ? assets.options : [];

                    if (expectedRows.length > 0) {
                        // Cada fila esperada debe existir y tener al menos un valor
                        const missingOrEmpty = expectedRows.find(rowKey => {
                            const row = rows.find(r => r.key === rowKey);
                            return !row || !Array.isArray(row.value) || row.value.length === 0;
                        });
                        if (missingOrEmpty) {
                            this.log.err(`The matrix question ${question.ref} requires an answer in every row`);
                            throw new SubmitError("REQUIRED", "No response");
                        }
                    } else {
                        // Sin lista esperada, aseguramos que todas las filas presentes tengan valor
                        if (rows.length === 0 || rows.some(r => !Array.isArray(r.value) || r.value.length === 0)) {
                            this.log.err(`The matrix question ${question.ref} requires an answer in every row`);
                            throw new SubmitError("REQUIRED", "No response");
                        }
                    }
                }

            }

            // SEND
            const response = await this.pushAnswers(false);

            if (!response) throw new SubmitError("SEND_FAILED", "No response");

            this.id = response;
            this.rememberSession();
            await this.processNextQuestion(questionContainer);
        } catch (error) {
            // Handle error in beforeSubmitEvent, send(), or afterSubmitEvent
            this.log.err(
                `An error occurred while submitting the form ${this.appId}:`,
                error
            );

            if (this.formOptionsConfig.afterSubmitEvent) {
                await this.formOptionsConfig.afterSubmitEvent({
                    loading: false,
                    progress: this.progress,
                    total: this.total,
                    error
                });
            }
        } finally {
            this.sending = false;
            // Shown again whatever came next: the next page, or the
            // auto-advanced one when its send failed.
            questionContainer?.style.removeProperty("visibility");
        }
    }

    /**
     * What the renderers call when an option that auto-advances is picked
     * (after AUTO_ADVANCE_DELAY_MS). Skipped while a send is in flight.
     */
    private autoSend() {
        if (this.sending) return;
        return this.send();
    }

    /**
     * Update feedback -> answers with the answers of the form in a JSON format
     * @returns
     * @public
     */
    public answer(): NativeAnswer[] {
        const formId = "magicfeedback-" + this.appId;
        const form: HTMLElement | null = document.getElementById(formId);

        if (!form) {
            this.log.err(`Form "${formId}" not found.`);
            this.feedback.answers = [];
            return [];
        }

        // Check if the required questions are answered
        const page = this.history.back();
        // Modo genérico: si no hay página en el historial, recolectamos respuestas directamente de los inputs
        if (!page) {
            this.feedback.answers = scrapeInputs(form);
            return this.feedback.answers;
        }

        const surveyAnswers: NativeAnswer[] = [];
        let hasError = false; // Flag to track if an error has occurred
        this.invalidEmail = false;

        const inputs = form.querySelectorAll(".magicfeedback-input");
        const priorityMap: Record<string, string[]> = {};
        const multipleChoiceMap: Record<string, string[]> = {};
        const pointSystemMap: Record<string, string[]> = {};
        const maxDiffMap: Record<string, MaxDiffSet> = {};

        inputs.forEach((input) => {
            const htmlInput = input as HTMLInputElement;
            const question = page.questions.find(q => htmlInput.name?.includes(q.ref));
            const inputType = htmlInput.type;
            const elementTypeClass = htmlInput.classList[0];

            const ans: NativeAnswer = {
                key: htmlInput.name,
                value: [],
            };

            const value = elementTypeClass === 'magicfeedback-consent' ?
                htmlInput.checked.toString() :
                htmlInput.value;

            if (!ans.key || ans.key === "") return;
            if (ans.key.startsWith("extra-option-")) {
                if (value !== "") {
                    ans.value.push(value);
                    surveyAnswers.push(ans);
                }
                return;
            }

            switch (question?.type) {
                case FEEDBACKAPPANSWERTYPE.EMAIL:
                case FEEDBACKAPPANSWERTYPE.TEXT:
                case FEEDBACKAPPANSWERTYPE.LONGTEXT:
                case FEEDBACKAPPANSWERTYPE.NUMBER:
                case FEEDBACKAPPANSWERTYPE.DATE:
                case FEEDBACKAPPANSWERTYPE.CONTACT:
                case FEEDBACKAPPANSWERTYPE.PASSWORD:
                    if (value !== "") {
                        if (inputType === "email") {
                            if (!validateEmail(value)) {
                                this.log.err("Invalid email");
                                hasError = true;
                                this.invalidEmail = true;
                            } else {
                                this.feedback.profile.push({
                                    key: "email",
                                    value: [value],
                                });
                                ans.value.push(value);
                                surveyAnswers.push(ans);
                            }
                        } else {
                            ans.value.push(value);
                            surveyAnswers.push(ans);
                        }
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.RADIO:
                    if (htmlInput.checked) {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE:
                case FEEDBACKAPPANSWERTYPE.MULTIPLECHOISE_IMAGE:
                    if (htmlInput.checked) {
                        if (!multipleChoiceMap[ans.key]) multipleChoiceMap[ans.key] = [];
                        multipleChoiceMap[ans.key].push(value);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.BOOLEAN:
                    if (htmlInput.checked) {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.CONSENT:
                    ans.value.push(htmlInput.checked.toString());
                    surveyAnswers.push(ans);
                    break;
                case FEEDBACKAPPANSWERTYPE.RATING_EMOJI:
                case FEEDBACKAPPANSWERTYPE.RATING_NUMBER:
                case FEEDBACKAPPANSWERTYPE.RATING_STAR:
                    if (htmlInput.checked) {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.SLIDER:
                    // The hidden input holds the position ("70"), or "" until the
                    // respondent drags it: an untouched slider sends no answer.
                    if (value !== "") {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.SELECT:
                    if (value !== "") {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.POINT_SYSTEM:
                    if (inputType === 'number' && htmlInput.id) {
                        if (!pointSystemMap[ans.key]) pointSystemMap[ans.key] = [];
                        if (value !== "") {
                            // "%" keeps the old "Label:60%"; a custom unit (DD-1107) is "Label:12".
                            const unit = htmlInput.dataset?.pointUnit;
                            pointSystemMap[ans.key].push(`${htmlInput.id}:${value}${!unit || unit === "%" ? "%" : ""}`);
                        }
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.PRIORITY_LIST:
                    // Agrupar los inputs hidden del priority list bajo la misma key
                    if (inputType === 'hidden') {
                        if (!priorityMap[ans.key]) priorityMap[ans.key] = [];
                        priorityMap[ans.key].push(value);
                    }
                    break;

                case FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX:
                    if ((input as HTMLInputElement).checked) {
                        ans.value.push(value);
                        surveyAnswers.push(ans);
                    }
                    break;
                case FEEDBACKAPPANSWERTYPE.MAX_DIFF: {
                    // Two radio groups per question, `${ref}-best` and `${ref}-worst`,
                    // grouped into one answer under the ref after the loop.
                    if (inputType !== 'radio' || !question) break;
                    const side = ans.key === `${question.ref}-best` ? 'best'
                        : ans.key === `${question.ref}-worst` ? 'worst'
                        : null;
                    if (!side) break;

                    if (!maxDiffMap[question.ref]) {
                        maxDiffMap[question.ref] = {set: question.assets?.setIndex ?? 1, shown: [], best: null, worst: null};
                    }
                    const set = maxDiffMap[question.ref];
                    // Every item has one radio per side; the "best" ones list the
                    // set in the order it was shown.
                    if (side === 'best') set.shown.push(value);
                    if (htmlInput.checked) set[side] = value;
                    break;
                }
                case FEEDBACKAPPANSWERTYPE.UPLOAD_IMAGE:
                case FEEDBACKAPPANSWERTYPE.UPLOAD_FILE: {
                    const uploadValues = getUploadValues(htmlInput);
                    if (uploadValues.length) {
                        ans.value.push(...uploadValues);
                        surveyAnswers.push(ans);
                    }
                    break;
                }
                default:
                    break;
            }
        });

        if (hasError) return [];

        // Agregar MULTIPLECHOICE como un único NativeAnswer por pregunta
        Object.entries(multipleChoiceMap).forEach(([k, arr]) => {
            if (!arr || arr.length === 0) return;
            surveyAnswers.push({key: k, value: arr});
        });

        // Agregar POINT_SYSTEM como un único NativeAnswer
        Object.entries(pointSystemMap).forEach(([k, arr]) => {
            if (!arr || arr.length === 0) return;
            surveyAnswers.push({key: k, value: arr});
        });

        // Agregar PRIORITY_LIST como un único NativeAnswer ordenado por índice
        Object.entries(priorityMap).forEach(([k, arr]) => {
            if (!arr || arr.length === 0) return;
            const sorted = arr.slice().sort((a, b) => Number(a.split('.')[0]) - Number(b.split('.')[0]));
            surveyAnswers.push({key: k, value: sorted});
        });

        // MAX_DIFF: one answer per question with this screen's set; the screens
        // answered on earlier pages are added after toBaseAnswers
        Object.entries(maxDiffMap).forEach(([k, set]) => {
            if (!set.best && !set.worst) return;
            surveyAnswers.push({key: k, value: [JSON.stringify([set])]});
        });

        // --- Agrupación especial para MULTI_QUESTION_MATRIX ---
        try {
            const matrixQuestions = page.questions.filter(q => q.type === FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX);
            matrixQuestions.forEach(mq => {
                // Respuestas individuales capturadas como ref-rowName
                const rowPrefix = mq.ref + '-';
                const rowAnswers = surveyAnswers.filter(a => a.key.startsWith(rowPrefix));
                if (rowAnswers.length === 0) return; // nada que agrupar

                // Crear estructura: [{ key: rowName, value: [selected] }, ...]
                const groupedRows = rowAnswers.map(r => ({
                    key: r.key.substring(rowPrefix.length),
                    value: r.value
                }));

                // El formato requerido: valor debe ser un array que contiene (una sola posición) un array de objetos fila
                const matrixAnswer: NativeAnswer = {
                    key: mq.ref,
                    value: [JSON.stringify(groupedRows)]
                };

                // Eliminar las respuestas individuales
                for (const ra of rowAnswers) {
                    const idx = surveyAnswers.findIndex(s => s.key === ra.key);
                    if (idx !== -1) surveyAnswers.splice(idx, 1);
                }

                // Añadir (o reemplazar si ya existiera) la respuesta agrupada
                const existingIndex = surveyAnswers.findIndex(a => a.key === mq.ref);
                if (existingIndex !== -1) {
                    surveyAnswers[existingIndex] = matrixAnswer;
                } else {
                    surveyAnswers.push(matrixAnswer);
                }
            });
        } catch (e) {
            this.log.err('Error agrupando MULTI_QUESTION_MATRIX', e);
        }


        // Multi-language surveys: the inputs hold the shown labels, but routing,
        // validation and storage all match on the default-language options.
        // After toBaseAnswers: the earlier screens are already in the base language.
        const baseAnswers = this.withEarlierMaxDiffSets(toBaseAnswers(surveyAnswers, page.questions), page.questions);

        this.feedback.answers = baseAnswers;
        page.setAnswer(baseAnswers);
        // DD-1097: what this page says now replaces what was saved for it.
        if (this.savedAnswers) {
            page.questions.forEach((q) => {
                this.savedAnswers!.delete(q.ref);
                this.savedAnswers!.delete(`extra-option-${q.ref}`);
            });
            baseAnswers.forEach((a) => this.savedAnswers!.set(a.key, a.value));
        }
        return baseAnswers;
    }

    /**
     * The API serves each screen of a MAX_DIFF as its own page, all with the same
     * ref, and the backend keeps only the last answer row per key. So every push
     * carries, under the ref, all the screens answered so far: those of the latest
     * earlier page that answered the ref, with the current screen replacing an
     * earlier answer to the same set. Going back works on its own, since the
     * rollback drops the later pages from the history.
     */
    private withEarlierMaxDiffSets(answers: NativeAnswer[], questions: NativeQuestion[]): NativeAnswer[] {
        return answers.map((answer) => {
            const isMaxDiff = questions.some(q => q.ref === answer.key && q.type === FEEDBACKAPPANSWERTYPE.MAX_DIFF);
            if (!isMaxDiff) return answer;

            const current = this.parseMaxDiffAnswer(answer);
            const earlier = this.parseMaxDiffAnswer(this.earlierAnswer(answer.key))
                .filter(set => !current.some(c => c.set === set.set));
            const sets = [...earlier, ...current].sort((a, b) => a.set - b.set);

            return {...answer, value: [JSON.stringify(sets)]};
        });
    }

    /** Latest answer to `key` on a page before the one being answered (history.back()). */
    private earlierAnswer(key: string): NativeAnswer | undefined {
        for (let i = this.history.size() - 2; i >= 0; i--) {
            const found = this.history.get(i)?.answers?.find(a => a.key === key);
            if (found) return found;
        }
        return undefined;
    }

    /**
     * The end screen this session ends on (DD-29): the one picked by the FINISH
     * route, with its message in the served language, or null for the default
     * end screen (also when the id is not in `style.endScreens`).
     */
    private endScreen(): {id: string; message: string} | null {
        if (!this.endScreenId) return null;
        const screens = this.formData?.style?.endScreens;
        const screen = Array.isArray(screens)
            ? screens.find((s: any) => s?.id === this.endScreenId)
            : undefined;
        if (!screen) return null;
        return {id: screen.id, message: typeof screen.message === "string" ? screen.message : ""};
    }

    /**
     * Finish the form
     * @public
     */

    public async finish() {
        this.completed = true;
        // DD-1097: a submitted survey is not reopened.
        this.forgetSession();
        clearResponseSeed(this.appId);
        this.timeToCompleted = Date.now() - this.timeToCompleted;
        this.feedback.metadata.push({key: "time-to-complete", value: [this.timeToCompleted.toString()]});
        const endScreen = this.endScreen();
        if (endScreen) this.feedback.metadata.push({key: "end-screen", value: [endScreen.id]});
        if (this.formOptionsConfig.addSuccessScreen) {
            const container = document.getElementById("magicfeedback-container-" + this.appId) as HTMLElement;
            // Remove the form
            if (container.childNodes.length > 0) container.removeChild(container.childNodes[0]);

            // Show the success message
            // The editor stores end screen messages as HTML; this screen shows text.
            const successMessage = renderSuccess(
                htmlToText(endScreen?.message) ||
                this.formOptionsConfig.successMessage ||
                t(this.lang(), "message.success")
            );

            container.appendChild(successMessage);
        }

        // The last page's answers were already pushed by send(), so the
        // completion push only closes the session (completed + metadata such as
        // time-to-complete). Re-scraping here would fail once the success
        // screen has replaced the form, and re-send the answers when it hasn't.
        this.feedback.answers = [];

        try {
            const response = await this.pushAnswers(true);

            if (!response) {
                // One error object for both callbacks (this one and the catch below), so a
                // host can tell it is the same failure. It was a plain string here.
                const error = new SubmitError("SEND_FAILED", `An error occurred while submitting the form ${this.appId}:`);
                if (this.formOptionsConfig.afterSubmitEvent) {
                    await this.formOptionsConfig.afterSubmitEvent({
                        loading: false,
                        progress: this.progress,
                        total: this.total,
                        completed: this.completed,
                        endScreen,
                        error
                    });
                }
                throw error;
            }

            this.id = response;

            // AFTER
            if (this.formOptionsConfig.afterSubmitEvent) {
                await this.formOptionsConfig.afterSubmitEvent({
                    response: this.id,
                    loading: false,
                    progress: this.progress,
                    total: this.total,
                    completed: this.completed,
                    endScreen,
                    error: null
                });
            }

        } catch (error) {
            // Handle error in beforeSubmitEvent, send(), or afterSubmitEvent
            this.log.err(
                `An error occurred while submitting the form ${this.appId}:`,
                error
            );

            if (this.formOptionsConfig.afterSubmitEvent) {
                await this.formOptionsConfig.afterSubmitEvent({
                    loading: false,
                    progress: this.progress,
                    total: this.total,
                    completed: this.completed,
                    endScreen,
                    error
                });
            }
        }
    }

    /**
     * Send
     * @param completed
     * @returns
     */
    private async pushAnswers(completed: boolean = false): Promise<string> {
        try {
            if (this.config.get<boolean>("dryRun")) {
                const dryRunSession = this.id || `dry-run-${this.appId}-${Date.now()}`;
                this.log.log(`Dry run enabled: skipping feedback submit for form ${this.appId}`);
                return dryRunSession;
            }

            // Define the URL and request payload
            const url = this.config.get("url");
            const body = {
                integration: this.appId,
                publicKey: this.publicKey,
                feedback: this.feedback,
                completed,
                // Sent on every call: the API stamps the `language` metric from the latest one.
                lang: this.lang(),
            }

            // Make the AJAX POST request
            return await sendFeedback(
                url as string,
                this.id ? {...body, sessionId: this.id} : body,
                this.log
            );

        } catch (error) {
            // Handle network or request error
            this.log.err(
                `An error occurred while submitting the form ${this.appId}:`,
                error
            );
            // You can perform error handling logic here if needed
            return '';
        }
    }

    /**
     * Call follow up question
     * @param question
     * @private
     */

    private async callFollowUpQuestion(question: NativeQuestion | null): Promise<NativeQuestion | null> {
        if (!question?.followup) return null;

        // There is nothing to follow up on when the question was left blank
        // (only possible when it is not required), so skip it instead of
        // blocking the survey: the user must always be able to move on.
        const answer = this.feedback.answers.find((a) => a.key === question.ref)
            ?? this.feedback.answers.find((a) => a.key.includes(question.ref) && !a.key.includes('extra-option'));
        const answerValue = answer?.value?.find((v) => v !== undefined && v !== null && v !== "");

        if (answerValue === undefined) {
            this.log.log(`The question ${question.ref} has no answer, skipping its follow up`);
            return null;
        }

        // DD-281: asked for while the respondent typed. Used only when it was
        // asked for this very answer (ready, or waited for if still in flight).
        this.cancelFollowUpPrefetchTimer(question.ref);
        const prefetched = this.followUpPrefetches.get(question.ref);
        if (prefetched && prefetched.answer === answerValue) {
            this.log.log(`Using the follow up of ${question.ref} asked for while typing`);
            return await prefetched.promise;
        }

        return await this.requestFollowUp(question, answerValue);
    }

    /**
     * POST /sdk/followUpQuestion for `answer` to `question`. Never throws: a
     * follow up is an enrichment, never a gate, so a failure is logged and the
     * survey continues with the next page (null).
     * @private
     */
    private async requestFollowUp(question: NativeQuestion, answer: any): Promise<NativeQuestion | null> {
        try {
            // Define the URL and request payload
            const url = this.config.get("url");

            const body = {
                answer,
                ...(this.publicKey !== '' && {publicKey: this.publicKey}),
                ...(this.publicKey === '' && {campaignSessionId: this.appId}),
                sessionId: this.id,
                question,
                // So the follow up doesn't ask what was already answered or
                // what a later question of the survey will ask anyway.
                previousAnswers: this.previousAnswers(question),
                upcomingQuestions: this.upcomingQuestions(),
                // The language the respondent sees: closed answers go in the
                // base language, so the follow up can't tell it from them (DD-495).
                lang: this.lang(),
            }

            return await getFollowUpQuestion(
                url as string,
                body,
                this.log,
            );
        } catch (error) {
            this.log.err(
                `An error occurred while requesting the follow up of ${question.ref} in the form ${this.appId}:`,
                error
            );
            return null;
        }
    }

    /**
     * DD-281: ask for the follow up of an open question while the respondent
     * types, so it is ready when they press Next instead of making them wait
     * for the AI. Asked when they stop typing for FOLLOWUP_PREFETCH_IDLE_MS or
     * leave the field. One listener on the questions container, which stays
     * the same for every page.
     * @private
     */
    private listenForFollowUpPrefetch(container: HTMLElement) {
        container.addEventListener("input", (event) => this.onFollowUpTyping(event.target, false));
        // blur does not bubble, focusout does
        container.addEventListener("focusout", (event) => this.onFollowUpTyping(event.target, true));
    }

    private onFollowUpTyping(target: EventTarget | null, leftField: boolean) {
        const question = this.followUpQuestionOf(target);
        if (!question) return;
        const input = target as HTMLInputElement | HTMLTextAreaElement;

        this.cancelFollowUpPrefetchTimer(question.ref);
        if (leftField) {
            this.prefetchFollowUp(question, input.value);
            return;
        }
        this.followUpPrefetchTimers.set(question.ref, setTimeout(() => {
            this.followUpPrefetchTimers.delete(question.ref);
            this.prefetchFollowUp(question, input.value);
        }, FOLLOWUP_PREFETCH_IDLE_MS));
    }

    /**
     * The open question with follow up (TEXT or LONGTEXT) of the page being
     * answered that `target` is the field of. Never on a follow up page: a
     * follow up never chains another one.
     * @private
     */
    private followUpQuestionOf(target: EventTarget | null): NativeQuestion | null {
        if (this.agentForm) return null;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return null;
        const page = this.history.back();
        if (!page || page.isFollowup) return null;
        const question = page.questions.find((q) => q.ref === target.name);
        if (!question?.followup) return null;
        const openTypes = [FEEDBACKAPPANSWERTYPE.TEXT, FEEDBACKAPPANSWERTYPE.LONGTEXT];
        return openTypes.includes(question.type as FEEDBACKAPPANSWERTYPE) ? question : null;
    }

    private cancelFollowUpPrefetchTimer(ref: string) {
        const timer = this.followUpPrefetchTimers.get(ref);
        if (timer !== undefined) clearTimeout(timer);
        this.followUpPrefetchTimers.delete(ref);
    }

    /**
     * Ask for the follow up of `answer`, unless it was already asked for. At
     * most one request in flight per question (each is an LLM call and the
     * endpoint is rate limited): an answer typed meanwhile is asked for when
     * the one in flight comes back. Nothing for an empty answer.
     * @private
     */
    private prefetchFollowUp(question: NativeQuestion, answer: string) {
        this.followUpLatestAnswer.set(question.ref, answer);
        if (answer.trim() === "") return;

        const current = this.followUpPrefetches.get(question.ref);
        if (current?.answer === answer) return;
        if (current && !current.done) return;

        const prefetch: FollowUpPrefetch = {answer, done: false, promise: Promise.resolve(null)};
        prefetch.promise = this.requestFollowUp(question, answer).then((followUp) => {
            prefetch.done = true;
            const latest = this.followUpLatestAnswer.get(question.ref);
            const stillOnPage = this.history.back()?.questions.some((q) => q.ref === question.ref);
            if (latest !== undefined && latest !== answer && stillOnPage) this.prefetchFollowUp(question, latest);
            return followUp;
        });
        this.followUpPrefetches.set(question.ref, prefetch);
    }

    /**
     * What the respondent already answered, earliest first, for the follow up
     * of `current`: every question in the history, the rest of the current
     * page included, but not `current` itself (sending it there suppresses
     * the follow up). A question answered twice (a MAX_DIFF over several
     * pages) keeps its latest answer, in its latest place.
     * @param current
     * @private
     */
    private previousAnswers(current: NativeQuestion): FollowUpPreviousAnswer[] {
        const byRef = new Map<string, FollowUpPreviousAnswer>();
        for (let i = 0; i < this.history.size(); i++) {
            const node = this.history.get(i);
            if (!node) continue;
            for (const question of node.questions) {
                if (question.ref === current.ref) continue;
                if (FOLLOWUP_SKIPPED_PREVIOUS_TYPES.includes(question.type as FEEDBACKAPPANSWERTYPE)) continue;
                const answer = this.followUpAnswerValue(question, node.answers?.find((a) => a.key === question.ref));
                if (answer === undefined) continue;
                byRef.delete(question.ref);
                byRef.set(question.ref, {title: question.title, answer});
            }
        }
        return [...byRef.values()];
    }

    /**
     * An answer as the follow up endpoint takes it: a string, a boolean for a
     * Yes/No question, or a list of strings. undefined when left blank.
     * @private
     */
    private followUpAnswerValue(question: NativeQuestion, answer: NativeAnswer | undefined): string | boolean | string[] | undefined {
        const values = (answer?.value ?? []).filter((v) => v !== undefined && v !== null && v !== "");
        if (values.length === 0) return undefined;

        if (question.type === FEEDBACKAPPANSWERTYPE.BOOLEAN && values.length === 1 && ["Yes", "No"].includes(values[0])) {
            return values[0] === "Yes";
        }

        if (question.type === FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX) {
            const rows = this.parseMatrixAnswerPre({key: question.ref, value: values});
            const lines = rows.map((r) => `${r.key}: ${(Array.isArray(r.value) ? r.value : [r.value]).join(", ")}`);
            return lines.length > 0 ? lines : undefined;
        }

        const strings = values.map((v) => typeof v === "string" ? v : JSON.stringify(v));
        return strings.length === 1 ? strings[0] : strings;
    }

    /**
     * What the survey will still ask, soonest first: the questions of the
     * pages ahead on the route the respondent will actually take. The route is
     * followed while it is certain, so it stops after a page whose way out
     * depends on its own answers, and before a page whose preconditions depend
     * on a question not answered yet.
     * @private
     */
    private upcomingQuestions(): FollowUpUpcomingQuestion[] {
        const current = this.history.back();
        if (!current) return [];

        const upcoming: FollowUpUpcomingQuestion[] = [];
        const seen = new Set<string>();
        const visited = new Set<string>();

        // The way out of the page being answered is known: its answers are in.
        let node: PageNode = current.isFollowup && current.origin ? current.origin : current;
        let answers: NativeAnswer[] | null = node.answers ?? [];

        while (!visited.has(node.id)) {
            visited.add(node.id);

            let nextId: string | undefined;
            if (answers) {
                const route = this.graph.findRoute(node, answers);
                nextId = !route
                    ? this.graph.getNextEdgeByDefault(node)
                    : route.transition === TransitionType.PAGE ? route.transitionDestiny ?? undefined : undefined;
            } else {
                // Not answered yet: only a page without conditions has a known way out
                const conditional = node.edges.some((e) =>
                    e.typeCondition !== ConditionType.DIRECT && e.typeCondition !== ConditionType.PRECONDITIONAL &&
                    e.typeCondition !== ConditionType.QUESTION && !isParameterShowRule(e));
                if (conditional) break;
                nextId = this.graph.getNextEdgeByDefault(node);
            }

            const next = nextId ? this.graph.getNodeById(nextId) : undefined;
            if (!next) break;

            const preconditions = next.edges.filter((e) =>
                e.typeCondition === ConditionType.PRECONDITIONAL || e.typeCondition === ConditionType.QUESTION);
            if (preconditions.some((e) => !this.latestAnswer(e.questionRef))) break;

            if (this.skipsByPreconditions(next)) {
                // Skipped pages route on with no answers (see renderNextQuestion)
                node = next;
                answers = [];
                continue;
            }

            for (const question of next.questions) {
                if (question.type === FEEDBACKAPPANSWERTYPE.INFO_PAGE) continue;
                if (this.hidesQuestion(next, question)) continue;
                // A MAX_DIFF is served as one page per screen, all with the same ref
                if (seen.has(question.ref)) continue;
                seen.add(question.ref);
                upcoming.push({title: question.title});
            }
            node = next;
            answers = null;
        }

        return upcoming;
    }

    /**
     * Process next question
     * @param form
     * @private
     */

    private async processNextQuestion(form: HTMLElement) {
        const page = this.history.back();

        if (!page) throw new SubmitError("NO_PAGE", "No page found");

        // A follow up page never chains another follow up: its questions come
        // back from the API flagged as `followup`, which would otherwise ask
        // for a follow up of the follow up on every submit.
        const followUpList = page.isFollowup ? [] : page.getFollowupQuestions();

        if (followUpList?.length === 0) {
            await this.renderNextQuestion(form, page);
            return;
        }

        const followUpQuestions = [];
        for (const followUp of followUpList) {
            const question = page.questions.find((q) => q.ref === followUp);
            if (question) {
                const followUpQuestion = await this.callFollowUpQuestion(question);
                if (followUpQuestion) followUpQuestions.push(followUpQuestion);
            }
        }

        if (followUpQuestions.length === 0) {
            await this.renderNextQuestion(form, page);
            return;
        }

        // Create a new page with the follow up questions
        const newPage = new Page(
            page.id,
            page.position,
            this.appId,
            followUpQuestions,
            page.edges
        );

        const n = new PageNode(
            page.id,
            page.position,
            page.edges,
            newPage,
            followUpQuestions,
            true
        );

        // Routing out of the follow up has to be resolved against the page that
        // produced it, not against the follow up itself.
        n.origin = page.isFollowup && page.origin ? page.origin : page;

        n.elements = renderQuestions(
            followUpQuestions,
            this.formOptionsConfig.questionFormat,
            this.lang(),
            this.formData?.product,
            () => this.autoSend()
        );

        // Update the progress +0.5, because the follow up questions are
        // not included in the graph and one page with follow up questions is considered as 2
        this.history.enqueue(n);
        this.syncBackButton();
        this.progress += 0.5;

        form.innerHTML = "";

        n.elements?.forEach((element) => form.appendChild(element));
        armGhostTapGuard(form);

        // AFTER
        if (this.formOptionsConfig.afterSubmitEvent) {
            await this.formOptionsConfig.afterSubmitEvent({
                response: this.id,
                loading: false,
                progress: this.progress,
                total: this.total,
                followup: n.isFollowup,
                completed: this.completed,
                error: null
            });
        }
        this.autofocusAfterRender("navigation");

    }

    /**
     * Render next question
     * @param form
     * @param page
     * @private
     */
    private async renderNextQuestion(form: HTMLElement, page: PageNode) {
        // A follow up page is not part of the graph: it only carries a copy of
        // the edges of the page that originated it, and `this.feedback.answers`
        // at this point holds the follow up answer alone. Routing with those
        // would never match a condition written against the original questions,
        // silently falling through to the next page by position. Resolve the
        // route with the origin node and with its answers instead.
        const routingNode = (page.isFollowup && page.origin) ? page.origin : page;
        const routingAnswers = routingNode === page
            ? this.feedback.answers
            : [...(routingNode.answers ?? []), ...this.feedback.answers];

        // Get next page from the graph
        const next = this.nextShownPage(routingNode, routingAnswers);
        const nextPage = next.page;

        if (!nextPage) {
            this.endScreenId = next.endScreenId;
            this.finish();
            return;
        }

        await this.showPage(form, nextPage);
    }

    /**
     * Draw `nextPage` in `form` and add it to the history. `typed` are answers
     * to put back into its questions (DD-1426), on top of the saved ones.
     * @private
     */
    private async showPage(form: HTMLElement, nextPage: PageNode, typed?: Map<string, string[]>) {
        nextPage.elements = renderQuestions(
            nextPage.questions,
            this.formOptionsConfig.questionFormat,
            this.lang(),
            this.formData?.product,
            () => this.autoSend()
        );

        // DD-1097: a reopened survey fills in what was saved further on.
        if (this.savedAnswers) prefillPage(nextPage.elements, nextPage.questions, this.savedAnswers);
        if (typed?.size) prefillPage(nextPage.elements, nextPage.questions, typed);

        form.innerHTML = "";

        nextPage.elements?.forEach((element) => form.appendChild(element));
        this.showUrlScore(form);
        armGhostTapGuard(form);
        // Prefilled options that auto-advance must not send the page by themselves.
        if (this.savedAnswers || typed?.size) cancelAutoAdvance(form);

        this.history.enqueue(nextPage);
        this.syncBackButton();
        this.progress = this.total - this.graph.findMaxDepth(nextPage)

        // AFTER
        if (this.formOptionsConfig.afterSubmitEvent) {
            await this.formOptionsConfig.afterSubmitEvent({
                response: this.id,
                loading: false,
                progress: this.progress,
                total: this.total,
                followup: nextPage.isFollowup,
                completed: this.completed,
                error: null
            });
        }
        this.autofocusAfterRender("navigation");
    }


    /**
     * The next page to show after `from`, answered with `answers`, and its
     * questions set (`questions`): pages whose preconditions are not met, or
     * whose questions are all hidden, are skipped, routing on from them with
     * no answers. No page: the survey ends, on `endScreenId` (DD-29).
     *
     * Questions hidden by earlier answers (DD-1094): a matrix whose rows come
     * from another question, and a question with its own "show only if" rule.
     * A hidden question is not required and sends no answer.
     * @private
     */
    private nextShownPage(from: PageNode, answers: NativeAnswer[]): {page: PageNode | null; endScreenId?: string} {
        let node = from;
        let routing = answers;
        // A survey has a finite number of pages; the guard stops a route loop.
        for (let steps = 0; steps <= (this.formData?.pages?.length ?? 0) + 1; steps++) {
            const next = this.graph.getNextPage(node, routing);
            if (!next) return {page: null, endScreenId: this.graph.getEndScreenId(node, routing)};

            if (!this.skipsByPreconditions(next)) {
                next.questions = pipeQuestions(
                    shownQuestions(next.allQuestions, (ref) => this.latestAnswer(ref))
                        .filter((question) => !this.hidesQuestion(next, question)),
                    (ref) => this.pipedAnswerText(ref));
                if (next.questions.length > 0) return {page: next};
            }
            node = next;
            routing = [];
        }
        return {page: null};
    }

    /**
     * Whether `page` has to be skipped because of its PRECONDITIONAL routes:
     * a NEXT route whose condition is met, or any ALLOW route that is not
     * (they combine with AND). Conditions are checked against the latest
     * answer to each route's question in the history.
     * @param page
     * @private
     */
    private skipsByPreconditions(page: PageNode): boolean {
        return this.blockedBy(page.edges.filter(edge =>
            edge.typeCondition === ConditionType.PRECONDITIONAL || isParameterShowRule(edge)));
    }

    /**
     * Whether `question` of `page` is hidden by its own QUESTION rules
     * (DD-1094): same logic as a page's preconditions, on the rules whose
     * `targetQuestionRef` is the question.
     */
    private hidesQuestion(page: PageNode, question: NativeQuestion): boolean {
        return this.blockedBy(page.edges.filter(edge =>
            edge.typeCondition === ConditionType.QUESTION && edge.targetQuestionRef === question.ref));
    }

    /**
     * Whether a set of show / skip rules blocks what they apply to: a NEXT
     * rule whose condition is met, or any ALLOW rule that is not (AND).
     */
    private blockedBy(routes: PageRoute[]): boolean {
        const preconditionalRoute: PageRoute[] = [...routes].sort((a, b) => {
            // Sort by position
            if (a.position < b.position) return -1;
            if (a.position > b.position) return 1;
            return 0;
        });

        if (preconditionalRoute.length === 0) return false;

        // Determine if there are ALLOW routes — if so, ALL must be satisfied (AND logic)
        const hasAllowRoutes = preconditionalRoute.some(route => route.transition === TransitionType.ALLOW);
        let allAllowMet = hasAllowRoutes; // starts true, will be set to false if any ALLOW fails
        // DD-1333: ALLOW rules with `matchAny` are one OR group (one met is enough)
        const anyGroup: boolean[] = [];

        for (const route of preconditionalRoute) {
            // FIX: Search the answer SPECIFIC to this route's questionRef, not a generic one
            // DD-1333: a parameter rule reads the survey link, not an answer
            const foundAnswer = route.typeCondition === ConditionType.PARAMETER
                ? urlParamAnswer(route.questionRef)
                : this.latestAnswer(route.questionRef);

            let conditionMet = false;
            if (foundAnswer) {
                const question = route.typeCondition === ConditionType.PARAMETER
                    ? undefined
                    : this.formData?.questions.find(q => q.ref === route.questionRef);
                const answerVals = Array.isArray(foundAnswer.value) ? foundAnswer.value : [foundAnswer.value];
                const routeVals = routeValuesFor(Array.isArray(route.value) ? route.value : [route.value], question);

                // Lógica especial para matrices
                if (question?.type === FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX) {
                    conditionMet = this.evaluateMatrixPreconditional(route, foundAnswer);
                } else {
                    switch (route.typeOperator) {
                        case 'EQUAL':
                            conditionMet = answerVals.some((v: any) => routeVals.includes(v));
                            break;
                        case 'NOEQUAL':
                            conditionMet = answerVals.every((v: any) => !routeVals.includes(v));
                            break;
                        case 'GREATER':
                            conditionMet = answerVals.some((v: any) => Number(v) > Number(routeVals[0]));
                            break;
                        case 'LESS':
                            conditionMet = answerVals.some((v: any) => Number(v) < Number(routeVals[0]));
                            break;
                        case 'GREATEREQUAL':
                            conditionMet = answerVals.some((v: any) => Number(v) >= Number(routeVals[0]));
                            break;
                        case 'LESSEQUAL':
                            conditionMet = answerVals.some((v: any) => Number(v) <= Number(routeVals[0]));
                            break;
                        case 'INQ':
                            conditionMet = answerVals.some((v: any) => routeVals.includes(v));
                            break;
                        case 'NINQ':
                            conditionMet = answerVals.every((v: any) => !routeVals.includes(v));
                            break;
                        default:
                            break;
                    }
                }
            }

            // Apply transition logic per route
            if (route.transition === TransitionType.ALLOW) {
                // FIX: AND logic — if ANY ALLOW condition fails, page is not allowed
                if (route.matchAny) {
                    anyGroup.push(conditionMet);
                } else if (!conditionMet) {
                    allAllowMet = false;
                }
            } else if (route.transition === TransitionType.NEXT && conditionMet) {
                return true;
            }
        }

        if (!hasAllowRoutes) return false;
        return !allAllowMet || (anyGroup.length > 0 && !anyGroup.some(Boolean));
    }

    // ===============================================
    // DD-1097: Save for later
    // ===============================================

    /**
     * Whether this survey offers "Save for later": the host asks for it (the
     * hosted survey link; popups never do) and the survey has it on. Never for
     * dynamic (AI) surveys or previews.
     * @public
     */
    public saveForLaterOn(): boolean {
        return this.formOptionsConfig.saveForLater === true &&
            this.formData?.style?.saveForLater === true &&
            this.formData?.mode !== "AGENT" &&
            !this.agentForm;
    }

    /** Where this browser keeps the session to reopen, per survey (or campaign link). */
    private resumeStorageKey(): string {
        return `magicfeedback-resume-${this.appId}`;
    }

    /** The session to reopen: `?resume=` on the link, else the one this browser kept. */
    private sessionToResume(): string | undefined {
        try {
            const fromLink = new URLSearchParams(window.location.search).get(RESUME_PARAM);
            if (fromLink) return fromLink;
        } catch (_) {
            // no window (tests)
        }
        try {
            const kept = localStorage.getItem(this.resumeStorageKey());
            if (kept) return JSON.parse(kept)?.sessionId || undefined;
        } catch (_) {
            // Safari private mode, partitioned iframes
        }
        return undefined;
    }

    /** Keep the session in this browser, so opening the survey again resumes it. */
    private rememberSession() {
        if (!this.saveForLaterOn() || !this.id || this.config.get<boolean>("dryRun")) return;
        try {
            localStorage.setItem(this.resumeStorageKey(), JSON.stringify({sessionId: this.id, savedAt: new Date().toISOString()}));
        } catch (e) {
            this.log.log("Could not keep the session to resume", e);
        }
    }

    private forgetSession() {
        try {
            localStorage.removeItem(this.resumeStorageKey());
        } catch (_) {
            // nothing kept
        }
    }

    /**
     * Ask the API for the saved answers of the session to reopen. A campaign
     * link (one per contact) needs no session id: the API finds its latest.
     * Anything not resumable (expired, submitted, unknown) starts fresh.
     * @private
     */
    private async loadSavedSession() {
        if (this.config.get<boolean>("dryRun")) return;
        const sessionId = this.sessionToResume();
        const campaign = this.publicKey === "";
        if (!sessionId && !campaign) return;

        const saved = await getSavedSession(this.url, {
            sessionId,
            ...(campaign ? {campaignSession: this.appId} : {integration: this.appId, publicKey: this.publicKey}),
        }, this.log);

        if (!saved?.sessionId || !saved.answers?.length) {
            if (sessionId) this.forgetSession();
            return;
        }
        this.id = saved.sessionId;
        this.savedAnswers = new Map(saved.answers.map((a) => [a.key, a.value]));
        this.rememberSession();
    }

    /** Questions that take an answer, once per ref (a MAX_DIFF is served on several pages). */
    private answerableRefs(): string[] {
        const refs = new Set<string>();
        (this.formData?.questions ?? []).forEach((q) => {
            if (q.type !== FEEDBACKAPPANSWERTYPE.INFO_PAGE) refs.add(q.ref);
        });
        return [...refs];
    }

    /**
     * Questions with an answer on the pages of the history (the current one
     * included). A saved answer of a page off the path taken (the respondent
     * went back and changed a routing answer) is not counted.
     */
    private answeredCount(): number {
        const answered = new Set<string>();
        for (let i = 0; i < this.history.size(); i++) {
            const page = this.history.get(i);
            (page?.answers ?? []).forEach((a) => {
                if (!a.key.startsWith("extra-option-") && a.value?.length) answered.add(a.key);
            });
            (page?.questions ?? []).forEach((q) => {
                if (this.savedAnswers?.get(q.ref)?.length) answered.add(q.ref);
            });
        }
        return this.answerableRefs().filter((ref) => answered.has(ref)).length;
    }

    /** Whether a required question of `page` has no saved answer. */
    private missesRequired(page: PageNode, saved: Map<string, string[]>): boolean {
        return page.questions.some((q) => q.require &&
            ![FEEDBACKAPPANSWERTYPE.CONSENT, FEEDBACKAPPANSWERTYPE.INFO_PAGE].includes(q.type as FEEDBACKAPPANSWERTYPE) &&
            !saved.get(q.ref)?.length);
    }

    /**
     * Rebuild the way the respondent went, from the first page (rendered and
     * in the history) through the saved answers: each page is rendered, filled
     * and added to the history as if sent, so Back shows it with its answers.
     * It stops on the first page left to answer: one with a required question
     * still empty, or with questions and no saved answer. A survey changed
     * since keeps the answers that still match; it never ends the survey by
     * itself. Answers saved for pages further on are filled in when those
     * pages come. Follow ups are not asked again.
     * @private
     */
    private replaySavedPages(questionContainer: HTMLElement) {
        const saved = this.savedAnswers;
        const first = this.history.back();
        if (!saved || !first) return;

        let page: PageNode = first;
        prefillPage(page.elements, page.questions, saved);

        for (;;) {
            const answers = answersFor(page.questions, saved);
            page.setAnswer(answers);

            // The first page left to answer: a required question still empty
            // (saved on this page, or added to the survey since), or a page
            // with questions and no saved answer. Stopping early costs one
            // Next: the pages after it are filled in as they come.
            if (this.missesRequired(page, saved)) break;
            const answerable = page.questions.some((q) => q.type !== FEEDBACKAPPANSWERTYPE.INFO_PAGE);
            if (answerable && answers.length === 0) break;

            const next = this.nextShownPage(page, answers).page;
            if (!next) break;

            next.elements = renderQuestions(
                next.questions,
                this.formOptionsConfig.questionFormat,
                this.lang(),
                this.formData?.product,
                () => this.autoSend()
            );
            prefillPage(next.elements, next.questions, saved);
            this.history.enqueue(next);
            page = next;
        }

        if (page !== first) {
            questionContainer.innerHTML = "";
            page.elements.forEach((element) => questionContainer.appendChild(element));
            armGhostTapGuard(questionContainer);
            this.syncBackButton();
        }
        // Filling ticks options that auto-advance: never on the way back in.
        cancelAutoAdvance(questionContainer);

        this.resumed = {
            sessionId: this.id,
            answered: this.answeredCount(),
            total: this.answerableRefs().length,
            // Set by generateForm from the progress, as the header counts.
            questionNumber: 1,
        };
        // Kept: the pages after this one are filled in as the respondent
        // goes on (renderNextQuestion), and each sent page updates it.
    }

    /**
     * "Save for later" (DD-1097): store what is on the current page, even with
     * required questions empty, and keep the session in this browser. The page
     * stays as it is: Next still works, and the host shows its Saved screen.
     * Returns how much is answered and the link that reopens the survey here
     * (on another device too). Throws a SubmitError when it could not save.
     * @public
     */
    public async saveForLater(): Promise<SaveForLaterResult> {
        if (!this.saveForLaterOn()) throw new SubmitError("SEND_FAILED", "Save for later is off");
        if (this.completed) throw new SubmitError("SEND_FAILED", "Already submitted");

        const questionContainer = document.getElementById("magicfeedback-questions-" + this.appId) as HTMLElement;
        cancelAutoAdvance(questionContainer);
        await awaitUploadReady(questionContainer);

        // The answers on screen, without the required check.
        this.answer();
        if (this.invalidEmail) throw new SubmitError("INVALID_EMAIL", "Invalid email");

        const response = await this.pushAnswers(false);
        if (!response) throw new SubmitError("SEND_FAILED", "No response");
        this.id = response;
        this.rememberSession();

        let resumeUrl = "";
        try {
            const url = new URL(window.location.href);
            url.searchParams.set(RESUME_PARAM, this.id);
            resumeUrl = url.toString();
        } catch (_) {
            // no window (tests)
        }

        return {
            sessionId: this.id,
            answered: this.answeredCount(),
            total: this.answerableRefs().length,
            resumeUrl,
        };
    }

    /** Display text of the latest answer to `ref` for `{{ref}}` piping (DD-1111). */
    private pipedAnswerText(ref: string): string | undefined {
        const question = this.formData?.questions?.find((q) => q.ref === ref);
        return answerDisplayText(question, this.latestAnswer(ref));
    }

    /** Latest answer to `key` in the history, current page included. */
    private latestAnswer(key: string): NativeAnswer | undefined {
        for (let i = this.history.size() - 1; i >= 0; i--) {
            const found = this.history.get(i)?.answers?.find((ans: NativeAnswer) => ans.key === key);
            if (found) return found;
        }
        return undefined;
    }

    /**
     * Hide the back button while there is no previous page to return to.
     * @private
     */
    private syncBackButton() {
        const form = document.getElementById("magicfeedback-" + this.appId);
        const backButton = form?.querySelector(".magicfeedback-back") as HTMLButtonElement | null;
        if (backButton) backButton.hidden = this.history.size() <= 1;
    }

    /**
     * Render back question
     * @private
     */
    public async back() {
        // On the first page there is nothing to go back to: rolling back would
        // empty the history and leave a blank form behind.
        if (this.history.size() <= 1) return;

        const form = document.getElementById("magicfeedback-questions-" + this.appId) as HTMLElement;

        cancelAutoAdvance(form);
        if (form && form.childNodes.length > 0) form.innerHTML = "";

        this.history.rollback();
        this.syncBackButton();

        const page = this.history.back();

        if (page) {
            page.elements?.forEach((element) => form.appendChild(element));
            armGhostTapGuard(form);
            this.progress = this.total - this.graph.findMaxDepth(page)
        } else {
            this.progress = this.history.size();
        }

        // AFTER
        if (this.formOptionsConfig.onBackEvent) {
            await this.formOptionsConfig.onBackEvent({
                loading: false,
                progress: this.progress,
                followup: page?.isFollowup || false,
                error: !page ? "No page found" : null
            });
        }
        if (page) this.autofocusAfterRender("navigation");
    }

    /**
     * Render a single question as a preview/test.
     * It does not modify the internal state (history, graph, progress) of the form.
     * @param selector ID of the container where the question will be injected.
     * @param question Full question object (NativeQuestion[] expected here).
     * @param options Optional configuration to customize format/language/product.
     * @returns HTMLElement container used.
     */
    public previewQuestion(
        selector: string,
        question: NativeQuestion | NativeQuestion[],
        options?: {
            format?: "standard" | "slim";
            language?: string;
            product?: any;
            style?: Record<string, any>;
            clearContainer?: boolean; // default true
            wrap?: boolean; // whether to create a wrapper div with a class
            mode?: "light" | "dark" | "auto"; // see generateFormOptions.mode
        }
    ): HTMLElement {
        const questionsArray: NativeQuestion[] = Array.isArray(question) ? question : [question];
        if (!questionsArray || questionsArray.length === 0) throw new Error("[MagicFeedback] No question provided for preview");

        const container = document.getElementById(selector);
        if (!container) throw new Error(`[MagicFeedback] Element with ID '${selector}' not found.`);

        const {
            format = this.formOptionsConfig.questionFormat || "standard",
            language = this.lang(),
            product = this.formData?.product || {customIcons: false},
            style = this.formData?.style || {},
            clearContainer = true,
            wrap = true,
            mode = this.formOptionsConfig?.mode,
        } = options || {};

        if (clearContainer) container.innerHTML = "";

        // The default stylesheet scopes its element rules (inputs, p, h2) to
        // the survey; this marks the preview host as part of it.
        container.classList.add("magicfeedback-preview");

        // Same per-integration primary color as the full form flow — see
        // applyPrimaryColor() for why hover/light/border are recomputed too.
        if (style?.primaryColor) applyPrimaryColor(container, style.primaryColor);
        applyColorMode(container, style, mode);

        applyDirection(container, language);

        // Reuse existing renderQuestions logic passing the question array
        let elements: HTMLElement[] = [];
        try {
            elements = renderQuestions(questionsArray, format, language, product);
        } catch (e) {
            this.log.err(e);
            throw e;
        }

        // If wrap is true, create a wrapper container to isolate preview styles
        let target = container;
        if (wrap) {
            const wrapper = document.createElement("div");
            wrapper.classList.add("magicfeedback-preview-question");
            target.appendChild(wrapper);
            target = wrapper;
        }

        elements.forEach(el => target.appendChild(el));
        return container;
    }

    private parseMaxDiffAnswer(ans: NativeAnswer | undefined): MaxDiffSet[] {
        if (!ans || typeof ans.value?.[0] !== 'string') return [];
        try {
            const parsed = JSON.parse(ans.value[0]);
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) {
            return [];
        }
    }

    private parseMatrixAnswerPre(ans: NativeAnswer): { key: string; value: any[] }[] {
        if (!ans || !ans.value) return [];
        if (ans.value.length === 1 && typeof ans.value[0] === 'string' && ans.value[0].trim().startsWith('[')) {
            try {
                const parsed = JSON.parse(ans.value[0]);
                if (Array.isArray(parsed)) return parsed;
            } catch (_) {
                return [];
            }
        }
        if (Array.isArray(ans.value) && ans.value.length > 0 && typeof ans.value[0] === 'object' && ans.value[0] !== null && 'key' in ans.value[0]) {
            return ans.value as { key: string; value: any[] }[];
        }
        return [];
    }

    private evaluateMatrixPreconditional(route: PageRoute, answer: NativeAnswer): boolean {
        const edgeVals = Array.isArray(route.value) ? route.value : [route.value];
        const optionFilter = new Set(route.option || []);
        const rows = this.parseMatrixAnswerPre(answer);
        if (!rows.length) return false;
        const relevantRows = optionFilter.size > 0 ? rows.filter(r => optionFilter.has(r.key)) : rows;
        if (!relevantRows.length) return false;
        const intersects = (rowValues: any[]) => rowValues.some(v => edgeVals.includes(v));
        const notIntersects = (rowValues: any[]) => rowValues.every(v => !edgeVals.includes(v));
        switch (route.typeOperator) {
            case 'EQUAL':
            case 'INQ':
                return relevantRows.some(r => intersects(Array.isArray(r.value) ? r.value : [r.value]));
            case 'NOEQUAL':
            case 'NINQ':
                return relevantRows.every(r => notIntersects(Array.isArray(r.value) ? r.value : [r.value]));
            case 'GREATER':
                return relevantRows.some(r => {
                    const vals = Array.isArray(r.value) ? r.value : [r.value];
                    return vals.some(val => edgeVals.some(edgeVal => Number(val) > Number(edgeVal)));
                });
            case 'LESS':
                return relevantRows.some(r => {
                    const vals = Array.isArray(r.value) ? r.value : [r.value];
                    return vals.some(val => edgeVals.some(edgeVal => Number(val) < Number(edgeVal)));
                });
            case 'GREATEREQUAL':
                return relevantRows.some(r => {
                    const vals = Array.isArray(r.value) ? r.value : [r.value];
                    return vals.some(val => edgeVals.some(edgeVal => Number(val) >= Number(edgeVal)));
                });
            case 'LESSEQUAL':
                return relevantRows.some(r => {
                    const vals = Array.isArray(r.value) ? r.value : [r.value];
                    return vals.some(val => edgeVals.some(edgeVal => Number(val) <= Number(edgeVal)));
                });
            default:
                return false;
        }
    }
}
