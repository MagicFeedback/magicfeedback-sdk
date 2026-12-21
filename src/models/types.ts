export type Key = string;

export type InitOptions = {
    env?: 'dev' | 'prod';
    debug?: boolean;
    dryRun?: boolean;
    // Survey language for every form (e.g. 'es'). When unset the browser or
    // device language is used, and the API falls back to the survey default.
    lang?: string;
};

export type NativeFeedbackAnswer = {
    id: string;
    type?: FEEDBACKAPPANSWERTYPE;
    value: string[];
};

export type NativeFeedbackProfile = {
    [key: string]: string;
};

export enum FEEDBACKAPPANSWERTYPE {
    CONTACT = "CONTACT",
    MULTIPLECHOISE_IMAGE = "MULTIPLECHOISE_IMAGE",
    EMAIL = "EMAIL",
    RATING_STAR = "RATING_STAR",
    RADIO = "RADIO",
    MULTIPLECHOICE = "MULTIPLECHOICE",
    SELECT = "SELECT",
    TEXT = "TEXT",
    LONGTEXT = "LONGTEXT",
    NUMBER = "NUMBER",
    RATING_EMOJI = "RATING_EMOJI",
    RATING_NUMBER = "RATING_NUMBER",
    DATE = "DATE",
    BOOLEAN = "BOOLEAN",
    PASSWORD = "PASSWORD",
    CONSENT = "CONSENT",
    MULTI_QUESTION_MATRIX = "MULTI_QUESTION_MATRIX",
    POINT_SYSTEM= "POINT_SYSTEM",
    PRIORITY_LIST = "PRIORITY_LIST",
    INFO_PAGE = "INFO_PAGE",
    UPLOAD_FILE = "UPLOAD_FILE",
    UPLOAD_IMAGE = "UPLOAD_IMAGE",
    MAX_DIFF = "MAX_DIFF",
    SLIDER = "SLIDER",
}

export class QuestionType{
    conf: any;
}

export type QuestionAssetsBase = {
    [key: string]: any;
    placeholder?: string;
    subtitle?: string | Record<string, string>;
    subtitleStyle?: string | string[];
    subtitleAlign?: "left" | "center" | "right";
    titleSize?: string;
    titleAlign?: string;
    titleStyle?: string | string[];
    maxCharacters?: number;
    randomPosition?: boolean;
    direction?: "row" | "column" | string;
    order?: "ltr" | "rtl" | string;
    min?: number;
    max?: number;
    minPlaceholder?: string;
    maxPlaceholder?: string;
    extraOption?: boolean;
    extraOptionText?: string;
    extraOptionPlaceholder?: string;
    /**
     * `false` turns off the auto-advance of this question: picking an option
     * no longer sends the page, the visitor presses "Next". Missing or `true`
     * keeps the behaviour of its type (it never adds auto-advance to a type
     * that doesn't have it).
     */
    autoAdvance?: boolean;
};

export type QuestionAssetsByType = {
    [FEEDBACKAPPANSWERTYPE.TEXT]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.LONGTEXT]: QuestionAssetsBase & {
        maxCharacters?: number;
    };
    [FEEDBACKAPPANSWERTYPE.NUMBER]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.RADIO]: QuestionAssetsBase & {
        exclusiveAnswers?: string[];
        maxOptions?: number;
        extraOption?: boolean;
        extraOptionText?: string;
        extraOptionPlaceholder?: string;
    };
    [FEEDBACKAPPANSWERTYPE.MULTIPLECHOICE]: QuestionAssetsByType[FEEDBACKAPPANSWERTYPE.RADIO] & {
        /**
         * DD-1095: "dropdown" shows the options as a searchable dropdown where
         * several can be picked (for long lists). Missing or "checkboxes" is
         * the usual checkbox list. The answer is the same in both.
         */
        display?: "checkboxes" | "dropdown";
        /** Placeholder of the dropdown's search box. Default "Search...". */
        searchPlaceholder?: string;
    };
    [FEEDBACKAPPANSWERTYPE.SELECT]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.DATE]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.EMAIL]: QuestionAssetsBase & {
        /** Adds an @ button next to ("outside") or inside the field, with a hint. */
        atButton?: "outside" | "inside";
    };
    [FEEDBACKAPPANSWERTYPE.PASSWORD]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.BOOLEAN]: QuestionAssetsBase & {
        addIcon?: boolean;
    };
    [FEEDBACKAPPANSWERTYPE.CONSENT]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.RATING_EMOJI]: QuestionAssetsBase & {
        min?: number;
        max?: number;
        minPlaceholder?: string;
        maxPlaceholder?: string;
        /** A text under each smiley, keyed by scale value (DD-1108). Hides min/max. */
        numberPlaceholders?: Record<number, string>;
        extraOption?: boolean;
        extraOptionText?: string;
    };
    [FEEDBACKAPPANSWERTYPE.RATING_NUMBER]: QuestionAssetsBase & {
        min?: number;
        max?: number;
        minPlaceholder?: string;
        maxPlaceholder?: string;
        numberPlaceholders?: Record<number, string>;
        /** Rating number in a row: each number's text above ("top", default) or below its chip. */
        numberPlaceholdersPosition?: 'top' | 'bottom';
        /** Rating number in a row: the min/max caption above or below; unset keeps the stylesheet's place. */
        minMaxPlaceholderPosition?: 'top' | 'bottom';
        extraOption?: boolean;
        extraOptionText?: string;
        ariaLabel?: string;
    };
    [FEEDBACKAPPANSWERTYPE.RATING_STAR]: QuestionAssetsBase & {
        minPlaceholder?: string;
        maxPlaceholder?: string;
        /** Filled stars: classic yellow ("yellow", default) or the survey's primary colour ("primary"). */
        starColor?: 'yellow' | 'primary';
    };
    [FEEDBACKAPPANSWERTYPE.MULTIPLECHOISE_IMAGE]: QuestionAssetsBase & {
        addTitle?: boolean;
        multiOption?: boolean;
        extraOption?: boolean;
        extraOptionValue?: any[];
    };
    [FEEDBACKAPPANSWERTYPE.MULTI_QUESTION_MATRIX]: QuestionAssetsBase & {
        options?: string[];
        exclusiveAnswers?: string[];
        /**
         * Ref of an earlier question (DD-1094). When set, the matrix only shows
         * the rows picked there (intersection with `options`) and is skipped when
         * none is left. See `shownQuestions`.
         */
        rowsFrom?: string;
    };
    [FEEDBACKAPPANSWERTYPE.PRIORITY_LIST]: QuestionAssetsBase & {
        limitPriority?: boolean;
        maxPriority?: number;
    };
    [FEEDBACKAPPANSWERTYPE.POINT_SYSTEM]: QuestionAssetsBase & {
        /** Unit shown next to each value ("Hours"); default "%". */
        pointUnit?: string;
        /** Amount the respondent splits across the options; default 100. */
        pointTotal?: number;
    };
    [FEEDBACKAPPANSWERTYPE.INFO_PAGE]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.UPLOAD_FILE]: QuestionAssetsBase & {
        multiple?: boolean;
        maxFiles?: number;
        /** Maximum size per file, in megabytes (MB). 0 / undefined = unlimited. */
        maxFileSize?: number;
    };
    [FEEDBACKAPPANSWERTYPE.UPLOAD_IMAGE]: QuestionAssetsByType[FEEDBACKAPPANSWERTYPE.UPLOAD_FILE];
    [FEEDBACKAPPANSWERTYPE.CONTACT]: QuestionAssetsBase;
    [FEEDBACKAPPANSWERTYPE.MAX_DIFF]: QuestionAssetsBase & {
        /** "Most" column header. Defaults to the translated "Most important". */
        bestLabel?: string | Record<string, string>;
        /** "Least" column header. Defaults to the translated "Least important". */
        worstLabel?: string | Record<string, string>;
        /** Shows "Block {k} of {n}" above the set. Default false. */
        showSetProgress?: boolean;
        /**
         * Set by the API when it expands the question into one page per screen:
         * this screen's position (1-based) and the number of screens. Missing
         * means a single screen with every item of `value`.
         */
        setIndex?: number;
        setCount?: number;
        /** Admin-side design settings; the API expands them and does not serve `design`. */
        itemsPerSet?: number;
        sets?: number;
        design?: number[][];
    };
    [FEEDBACKAPPANSWERTYPE.SLIDER]: QuestionAssetsBase & {
        /** Lowest answer. Default 0. */
        min?: number;
        /** Highest answer, above `min`. Default 100. */
        max?: number;
        /** Distance between two positions, above 0. (max - min) must be a multiple of it. Default 1. */
        step?: number;
        minPlaceholder?: string;
        maxPlaceholder?: string;
        /** Label under the centre. Empty or missing hides it. */
        middlePlaceholder?: string;
        /** Starting position. Missing: no answer until the respondent drags the handle. */
        startValue?: number;
        /** Value bubble above the handle once answered. Default true. */
        showValue?: boolean;
        ariaLabel?: string | Record<string, string>;
    };
};

export type QuestionAssetsFor<T extends FEEDBACKAPPANSWERTYPE | string> =
    T extends FEEDBACKAPPANSWERTYPE ? QuestionAssetsByType[T] & QuestionAssetsBase : QuestionAssetsBase;

export type NativeQuestion<T extends FEEDBACKAPPANSWERTYPE | string = FEEDBACKAPPANSWERTYPE | string> = {
    id: string;
    title: string;
    type: T;
    questionType: QuestionType;
    ref: string;
    require: boolean;
    external_id: string;
    value: string[];
    defaultValue: string;
    appId?: string;
    followup: boolean;
    position: number;
    assets: QuestionAssetsFor<T>;
    refMetric: string;
    integrationId: string;
    integrationPageId: string;
    generatedAt?: string | null;
    updatedAt?: string | null;
    status?: string;
    followupQuestion?: string[]; // Nueva propiedad opcional
    // Multi-language surveys: default-language originals, sent by the API only
    // when it serves a language other than the survey's default (`lang[0]`).
    baseValue?: any[];
    baseDefaultValue?: string;
};

export type NativeAnswer = {
    key: string;
    // value se amplía a any[] para soportar casos especiales como MULTI_QUESTION_MATRIX donde
    // se requiere una estructura anidada: [ [ { key: rowKey, value: [..] }, ... ] ]
    // Mantener string[] también funciona porque strings siguen siendo válidos dentro de any[]
    value: any[];
};

/** A question the respondent already answered, as the follow up endpoint takes it. */
export type FollowUpPreviousAnswer = {
    title: string;
    answer: string | boolean | string[];
};

/** A question the survey will still ask, as the follow up endpoint takes it. */
export type FollowUpUpcomingQuestion = {
    title: string;
};

/**
 * One MAX_DIFF screen as it is sent: its position in the design (1-based), the
 * items shown, in the order they were shown, and the two picks. The answer value
 * is `[JSON.stringify(MaxDiffSet[])]` with every screen answered so far.
 */
export type MaxDiffSet = {
    set: number;
    shown: string[];
    best: string | null;
    worst: string | null;
};

export type NativeFeedback = {
    text: string,
    answers: NativeAnswer[],
    profile: NativeAnswer[],
    metrics: NativeAnswer[],
    metadata: NativeAnswer[],
}

//===============================================
// Agent survey (dynamic, AI-driven surveys)
//===============================================

export type ConversationRole = "agent" | "user";

/**
 * One entry of the running transcript. The agent endpoints are stateless, so the
 * FULL conversation is resent on every /next call.
 */
export type ConversationTurn = {
    role: ConversationRole;
    content: string;
    questionType?: string;
    questionRef?: string;
};

/**
 * Question fields the agent endpoints return. `nextQuestion` is documented as a
 * plain string, but the backend may also ship a full NativeQuestion (here or
 * under `question`). The adapter normalizes both shapes.
 */
export type AgentQuestionPayload = {
    nextQuestion?: string | NativeQuestion | null;
    question?: NativeQuestion | null;
    questionType?: string;
    questionRef?: string;
    questionValues?: string[] | null;
    isFromBase?: boolean;
};

export type AgentStartRequest = {
    publicKey: string;
    privateKey?: string;
    integrationId: string;
    /** Preview run (dryRun): the API stores no answer and publishes no completion. */
    preview?: boolean;
};

export type AgentStartResponse = AgentQuestionPayload & {
    sessionId: string;
    coverageGaps?: string;
    maxTurns: number;
    currentTurn: number;
};

export type AgentNextRequest = AgentStartRequest & {
    sessionId: string;
    conversation: ConversationTurn[];
    currentTurn: number;
    lastAnswer: string;
    lastQuestionRef?: string;
    askedRefs?: string[];
};

export type AgentNextResponse = AgentStartResponse & {
    shouldEnd: boolean;
    answerType?: string;
    topic?: string;
    coverageSummary?: string;
};

/** `answerType` value that means the answer was blocked by content moderation. */
export const AGENT_ANSWER_TYPE_BLOCKED = "ABUSIVE_OR_OFFENSIVE";

export type AgentEndReason =
    | "SHOULD_END"   // shouldEnd === true
    | "NO_QUESTION"  // question text null/empty (moderation scrubbed it, or AI outage)
    | "TYPE_NONE"    // questionType === "NONE"
    | "BLOCKED"      // answerType === ABUSIVE_OR_OFFENSIVE
    | "MAX_TURNS";   // client-side hard stop

/**
 * The normalized result of one server response. Being a discriminated union is
 * the point: consumers must switch on `kind`, so there is no code path that can
 * read `nextQuestion` without going through the OR'd end detection.
 */
export type AgentStep =
    | {
        kind: "QUESTION";
        question: NativeQuestion;
        isFromBase: boolean;
        currentTurn: number;
        maxTurns: number;
        topic?: string;
        coverageGaps?: string;
        coverageSummary?: string;
    }
    | {
        kind: "END";
        reason: AgentEndReason;
        currentTurn: number;
        maxTurns: number;
        coverageSummary?: string;
    };

export type generateFormOptions = {
    addButton?: boolean;
    sendButtonText?: string;
    backButtonText?: string;
    nextButtonText?: string;
    startButtonText?: string;
    addSuccessScreen?: boolean;
    successMessage?: string;
    questionFormat?: "standard" | "slim";
    getMetaData?: boolean;
    customMetaData?: NativeAnswer[];
    tag?: generateFormOptionsTag;
    afterSubmitEvent?: Function;
    beforeSubmitEvent?: Function;
    onFinishEvent?: Function;
    onLoadedEvent?: Function;
    onBackEvent?: Function;
    // Survey language for this form, overriding init({lang}) and the browser.
    lang?: string;
    /**
     * Put the cursor in the first question of a page when it is a text field
     * (TEXT, LONGTEXT, EMAIL, NUMBER, or the first field of CONTACT). A page
     * that starts with any other question type is left alone.
     * - "always": on the first page too, as soon as the survey is shown.
     * - "navigation": only after "Start", "Next" or "Back", when the visitor
     *   has just tapped. Integrations that show the survey later than it is
     *   rendered (a popup revealed once painted) use this and call
     *   `focusFirstQuestion()` themselves when it becomes visible.
     * Missing or false: no automatic focus (the behaviour so far).
     */
    autofocus?: "always" | "navigation" | false;
    /**
     * Light or dark palette (DD-238). "auto" (default) picks it from the
     * survey Style: a dark boxBackgroundColor (or backgroundColor when there is
     * no box) renders the dark palette. "light" / "dark" force it, for hosts
     * that follow their app's own appearance. In dark the Style's optional
     * `dark` block (same keys as the Style) is used first.
     */
    mode?: "light" | "dark" | "auto";
    /**
     * DD-1097: the host offers "Save for later" (hosted survey link only;
     * popups never pass it). Used only when the survey's Style has
     * `saveForLater` on. Then every page is stored as a saved session that the
     * survey resumes: from `?resume=<session>` on the link, from this browser,
     * or by itself on a campaign link. See `saveForLater()`.
     */
    saveForLater?: boolean;
};

/** What `saveForLater()` returns (DD-1097). */
export type SaveForLaterResult = {
    sessionId: string;
    /** Questions with an answer so far. */
    answered: number;
    /** Questions in the survey (info pages left out). */
    total: number;
    /** The current link with `resume=<sessionId>`: opens the survey where it was left. */
    resumeUrl: string;
};

/** Sent as `resumed` in onLoadedEvent when a saved survey was reopened (DD-1097). */
export type ResumedSurvey = {
    sessionId: string;
    /** Questions with a saved answer. */
    answered: number;
    total: number;
    /** The question the survey reopened on, as the progress counts it (progress + 1). */
    questionNumber: number;
};

enum generateFormOptionsTag {
    FORM = "form",
    DIV = "div",
}

/**
 * Options for an agent (dynamic) survey. Superset of `generateFormOptions`, so
 * every existing lifecycle hook and button label keeps working.
 */
export type agentFormOptions = generateFormOptions & {
    /**
     * Language used for placeholders, Yes/No labels and localized titles.
     * Agent mode does not fetch the integration, so it cannot infer it.
     * Default "en".
     */
    lang?: string;
    /**
     * Brand color scoped to the survey container. Agent mode does not fetch the
     * integration, so `style.primaryColor` has to be supplied here (the
     * auto-detected path via `form()` picks it up from the payload instead).
     */
    primaryColor?: string;
    /** Delimiter used to join MULTIPLECHOICE selections into `lastAnswer`. Default ", ". */
    answerDelimiter?: string;
    /** Shown when the agent blocks the conversation (abusive/off-limits answer). */
    blockedMessage?: string;
    /** Error shown when a required question is submitted empty. */
    requiredMessage?: string;
    /** Error shown when an email field holds text that is not an email address. */
    invalidEmailMessage?: string;
    /** Message shown while backing off from a 429. `{seconds}` is interpolated. */
    rateLimitMessage?: string;
    /** Restore an in-flight session from localStorage on generate(). Default true. */
    resume?: boolean;
    /**
     * Enables a client-only back button. Off by default: answers persist server
     * side BEFORE the AI call and there is no endpoint to retract them, so going
     * back leaves a duplicate stored answer for the same ref.
     */
    allowBack?: boolean;
    /** Value sent as `lastAnswer` when an optional question is left empty. Default "". */
    emptyAnswerText?: string;
    /** Fired once per rendered agent turn, with the agent-specific metadata. */
    onAgentTurnEvent?: Function;
};

/**
 * Input for previewing a single page in the survey creator without persisting feedback.
 * The caller provides everything needed to render the page so no API call is made.
 */
export type PreviewPageInput = {
    /**
     * Page to render. Can be a Page instance or a plain object with at least integrationQuestions.
     */
    page: {
        id?: string;
        position?: number;
        integrationQuestions: NativeQuestion[];
        integrationPageRoutes?: any[];
    };
    /**
     * Survey identity. Affects buttons (MAGICSURVEY shows back/next, MAGICFORM shows submit).
     * Defaults to 'MAGICFORM'.
     */
    identity?: string;
    /**
     * Language code used to localize question titles. Defaults to 'en'.
     */
    lang?: string;
    /**
     * Product config (custom icons, ids, etc). Optional.
     */
    product?: any;
    /**
     * Style overrides. Optional.
     */
    style?: Record<string, any>;
    /**
     * Optional app id used as a label/identifier for the preview container. Defaults to 'preview'.
     */
    appId?: string;
};
