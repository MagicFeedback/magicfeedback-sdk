# MagicFeedback SDK

Browser SDK for rendering MagicFeedback surveys/forms, resuming sessions, previewing question definitions, and sending feedback directly from your app.

## What this SDK covers

- Render a hosted MagicFeedback form with `appId` + `publicKey`
- Resume an existing survey flow with `sessionId`
- Submit feedback directly when you already own the UI
- Preview one or more question objects locally
- Use the bundled default theme or override CSS variables

## Important before you start

- This is a browser-oriented SDK. It relies on `window`, `document`, `navigator`, and `localStorage`.
- Use it on the client side only. Server-side rendering and Node-only execution are not supported.
- Call `magicfeedback.init()` before `form()`, `session()`, or `send()`. `init()` sets the API base URL.
- `form.generate()` expects a DOM element id such as `"survey-root"`, not a CSS selector such as `"#survey-root"`.

## Install

Install from [npm](https://www.npmjs.com/package/@magicfeedback/native):

```sh
npm install @magicfeedback/native
```

## Quick start

### Plain HTML

```html
<link
  rel="stylesheet"
  href="./node_modules/@magicfeedback/native/dist/styles/magicfeedback-default.css"
/>

<div id="survey-root"></div>

<script src="./node_modules/@magicfeedback/native/dist/magicfeedback-sdk.browser.js"></script>
<script>
  window.magicfeedback.init({
    env: "prod",
    debug: false
  });

  const form = window.magicfeedback.form("APP_ID", "PUBLIC_KEY");

  form.generate("survey-root", {
    addButton: true,
    addSuccessScreen: true
  });
</script>
```

### Vite / Webpack / SPA

```ts
import magicfeedback from "@magicfeedback/native";
import "@magicfeedback/native/dist/styles/magicfeedback-default.css";

magicfeedback.init({
  env: "prod"
});

const form = magicfeedback.form("APP_ID", "PUBLIC_KEY");

await form.generate("survey-root", {
  addButton: true,
  addSuccessScreen: true
});
```

```html
<div id="survey-root"></div>
```

## Initialization

`init()` should be called once before any networked usage.

```ts
magicfeedback.init({
  env: "prod",
  debug: false,
  dryRun: false
});
```

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `env` | `"prod" \| "dev"` | `"prod"` | Selects the production or development API host. |
| `debug` | `boolean` | `false` | Enables console logging. |
| `dryRun` | `boolean` | `false` | Loads and navigates forms without sending feedback or requesting follow-up questions. |
| `lang` | `string` | browser language | Survey language for every form (see [Multi-language surveys](#multi-language-surveys)). |

`dryRun` is the safest way to QA a survey before giving it to a client.

## Render a form

Create a form instance with an app id and public key:

```ts
const form = magicfeedback.form("APP_ID", "PUBLIC_KEY");
```

Then render it into a container:

```ts
await form.generate("survey-root", {
  addButton: true,
  sendButtonText: "Send",
  backButtonText: "Back",
  nextButtonText: "Next",
  startButtonText: "Start",
  addSuccessScreen: true,
  successMessage: "Thank you for your feedback!",
  questionFormat: "standard",
  getMetaData: true,
  customMetaData: [
    { key: "customer-id", value: ["acme-42"] },
    { key: "plan", value: ["enterprise"] }
  ],
  onLoadedEvent: ({ formData, progress, total, error }) => {
    console.log("loaded", { formData, progress, total, error });
  },
  beforeSubmitEvent: ({ progress, total }) => {
    console.log("before submit", { progress, total });
  },
  afterSubmitEvent: ({ response, progress, total, completed, followup, error }) => {
    console.log("after submit", {
      response,
      progress,
      total,
      completed,
      followup,
      error
    });
  },
  onBackEvent: ({ progress, followup, error }) => {
    console.log("back", { progress, followup, error });
  }
});
```

### `generate()` options used by the current runtime

| Option | Default | Description |
| --- | --- | --- |
| `addButton` | `true` | Renders the built-in action buttons. |
| `sendButtonText` | translated (`"Send"`) | Label for the final submit button. |
| `backButtonText` | translated (`"Back"`) | Label for the back button. |
| `nextButtonText` | translated (`"Next"`) | Label for the next button in multi-step flows. |
| `startButtonText` | translated (`"Go!"`) | Label for the start button when the form has a backend start message. |
| `addSuccessScreen` | `true` | Shows the built-in success view when the flow finishes. |
| `successMessage` | translated (`"Thank you for your feedback!"`) | Custom success text. |
| `questionFormat` | `"standard"` | `"standard"` or `"slim"`. |
| `getMetaData` | `true` | Appends browser and page metadata automatically. |
| `customMetaData` | `[]` | Extra metadata merged into `feedback.metadata` when `getMetaData` is enabled. |
| `onLoadedEvent` | `undefined` | Called after the form or start screen is ready. |
| `beforeSubmitEvent` | `undefined` | Called before a page is submitted. |
| `afterSubmitEvent` | `undefined` | Called after a page submit, follow-up render, or final completion. |
| `onBackEvent` | `undefined` | Called after navigating back. |
| `lang` | `init({lang})`, then browser language | Survey language for this form (see [Multi-language surveys](#multi-language-surveys)). |
| `autofocus` | `false` | `"always"` or `"navigation"`: puts the cursor in the first question of a page when it is a text field (see [Focus on text questions](#focus-on-text-questions)). |

When `getMetaData` is enabled, the SDK includes the current URL, origin, pathname, query string, user agent, browser language, platform, app metadata, screen size, and the session id when rendering from `session()`. Query params are also expanded into metadata entries as `query-<param>` with all values for that param.

### Focus on text questions

With `autofocus`, the cursor goes to the first question of a page when it is a text field (`TEXT`, `LONGTEXT`, `EMAIL`, `NUMBER`, or the first field of `CONTACT`). Only the first question counts: a page that starts with a rating and has a text field after it is left alone.

- `"always"`: on the first page too, as soon as the survey is rendered. Fits a survey that fills the page.
- `"navigation"`: only after "Start", "Next" or "Back", when the visitor has just tapped. Fits a survey embedded in a page, where taking the focus on load would pop up the keyboard on a phone before the visitor has touched anything.

The focus never moves away from an editable field outside the survey, so a visitor typing in the host page's own form keeps their cursor. It is applied after `onLoadedEvent`, `afterSubmitEvent` or `onBackEvent`, so an integration that disables the questions while a page loads can enable them again in that hook.

If you show the survey later than it is rendered (for example, a popup revealed once its content is painted), a hidden field cannot take the focus: use `"navigation"` and call `form.focusFirstQuestion()` when it becomes visible. It returns whether the focus moved.

## Resume an existing session

If you already have a MagicFeedback session id, render it directly:

```ts
magicfeedback.init({ env: "prod" });

const form = magicfeedback.session("SESSION_ID");
await form.generate("survey-root", {
  addButton: true
});
```

## Manual navigation

If you want to control your own buttons, disable the built-in actions and call `send()` / `back()` yourself.

```ts
const form = magicfeedback.form("APP_ID", "PUBLIC_KEY");

await form.generate("survey-root", {
  addButton: false
});

document.getElementById("next-btn")?.addEventListener("click", () => {
  form.send(
    [{ key: "source", value: ["pricing-page"] }],
    [{ key: "account-score", value: ["92"] }],
    [{ key: "customer-email", value: ["user@example.com"] }]
  );
});

document.getElementById("back-btn")?.addEventListener("click", () => {
  form.back();
});
```

`form.send()` accepts arguments in this order:

1. `metadata`
2. `metrics`
3. `profile`

Each item should follow the same shape:

```ts
{ key: "some-key", value: ["some-value"] }
```

## Auto-advance

On a page with a single question, picking an option submits the page by itself for these types:

- `BOOLEAN`
- `RADIO` (not its extra "Other" option)
- `RATING_NUMBER`, `RATING_STAR`, `RATING_EMOJI` (their extra option included)
- `MULTIPLECHOISE_IMAGE` when it is single choice
- `CONSENT`
- the "skip" checkbox of a `LONGTEXT` with `maxCharacters` and an extra option

Since 2.2.31 the page is submitted 300ms after the pick, so the choice is seen checked first. Picking again inside that window restarts it and only the last pick is sent, once. Pressing "Next" inside the window sends the page once, and nothing is sent if the page has changed by then. Keyboard selection waits the same. Pages with several questions never auto-advance, and Enter in a `TEXT` field submits right away.

A question with `assets.autoAdvance: false` doesn't auto-advance: the respondent presses "Next". Missing or `true` keeps the behaviour above (`true` never adds auto-advance to other types). With `addButton: false`, make sure your own "Next" calls `form.send()`, or a question with auto-advance off can't be left.

A link can prefill a question with `?<ref>=<value>`. Add `autoadvance=true` (or `1`) and the first page is sent on its own as soon as it loads, without being shown: `https://survey.example/…?experience=4&autoadvance=true`. `onLoadedEvent` then comes with `loading: true` and `autoAdvancing: true`, so keep your loader up until `afterSubmitEvent` brings the next page; if the send fails, the prefilled page is shown so the visitor can send it. Email "Quick answer" links use it so the score is stored on the click, even if the visitor leaves right after. It only acts on the first page, once per load, when that page has a single question and the URL value matched an option; otherwise the visitor presses "Next" as usual. With a welcome message it happens after "Start".

## Send feedback directly

Use `magicfeedback.send()` when you do not want the SDK to render any UI.

```ts
await magicfeedback.send(
  "APP_ID",
  "PUBLIC_KEY",
  {
    text: "",
    answers: [
      { key: "nps", value: ["9"] },
      { key: "favorite-feature", value: ["Conditional logic"] }
    ],
    metadata: [
      { key: "source", value: ["pricing-page"] }
    ],
    metrics: [
      { key: "plan", value: ["pro"] }
    ],
    profile: [
      { key: "email", value: ["user@example.com"] }
    ]
  },
  true
);
```

Signature:

```ts
magicfeedback.send(
  appId,
  publicKey,
  feedback,
  completed = true,
  id?,
  privateKey?
);
```

## Preview a question locally

`previewQuestion()` renders one question or an array of questions without changing the internal flow state.

```ts
const previewForm = magicfeedback.form("demo", "demo");

previewForm.previewQuestion("preview-root", {
  id: "q_text",
  title: "What is your name?",
  type: "TEXT",
  questionType: { conf: [] },
  ref: "name",
  require: true,
  external_id: "",
  value: [],
  defaultValue: "",
  followup: false,
  position: 1,
  assets: {
    placeholder: "Type your name",
    subtitle: "Used only for preview"
  },
  refMetric: "",
  integrationId: "demo",
  integrationPageId: "demo"
}, {
  format: "standard",
  language: "en",
  product: { customIcons: false },
  clearContainer: true,
  wrap: true
});
```

This is useful for QA, local demos, and visual regression checks.

## Languages

Every string the SDK renders itself — input placeholders, yes/no labels, upload
copy, the priority-list modal, the action buttons and the success, required and
rate-limit messages — is translated into:

`en` · `da` · `fi` · `no` · `sv` · `es` · `pt` · `fr` · `de` · `it` · `nl` · `pl` ·
`bg` · `cs` · `el` · `et` · `ga` · `hr` · `hu` · `lt` · `lv` · `mt` · `ro` · `sk` ·
`sl` · `ca` · `ar` · `bn`

That is the 24 official EU languages plus Norwegian, Catalan, Arabic and Bengali
(`SUPPORTED_LANGUAGES`). The 13 EU languages added in 2.2.39 (`bg` to `sl`) are
machine translated and still need a review by native speakers.

The language is the one the survey is shown in (see below; `lang` in agent
mode), and regional tags are accepted: `es-ES`, `pt_BR` and `nb-NO` resolve to
`es`, `pt` and `no`. Anything unknown falls back to English.

`ru`, `ja`, `zh` and `ko` are partially translated (yes/no labels and the
priority-list modal); their remaining strings fall back to English.

Anything you set explicitly — `sendButtonText`, `successMessage`, etc. — always
wins over the translation.

### Multi-language surveys

A survey can hold several languages: `formData.lang` lists them and `lang[0]`
is the default. The SDK asks the API for one language with `?lang=` and picks it
in this order:

1. `generate(selector, { lang })`
2. `init({ lang })`
3. the browser language (`navigator.languages` / `navigator.language`), which
   is also the device language inside a mobile webview

The code is normalized to two lowercase letters (`es-ES` → `es`, `nb` → `no`).
If the survey does not support it, the API serves the default language. Read the
language actually shown with `form.getLang()` or from `lang` in `onLoadedEvent`.

Answers are always sent in the survey's default language: a respondent who picks
"Satisfecho" in Spanish submits the default-language option at the same index
(the API sends it as `baseValue`), so routing and reports keep working. Every
`POST /sdk/feedback` carries the shown language as `lang`. URL prefills
(`?<ref>=<option>`) are written in the default language too.

### Right-to-left

Arabic renders mirrored. The SDK writes `dir="rtl"` and a `.magicfeedback-rtl`
class on its own container (and on the priority-list modal, which is portaled to
`<body>`); every other language is explicitly marked `ltr`, so a container reused
for a second survey never stays flipped. `magicfeedback-default.css` uses logical
properties throughout, so labels, radios, checkboxes, the select caret, matrix
tables, rating scales and the modal all mirror from that one attribute — nothing
is required from the host page, and an RTL survey embedded in an LTR page (or the
reverse) renders correctly because the attribute is scoped to our subtree.

Latin/numeric fields (`email`, `url`, `number`, `tel`, `date`, `time`) keep an
LTR text direction inside an RTL survey so punctuation stays where the user
expects, while still aligning to the start of the line.

If you override our styles, prefer logical properties (`text-align: start`,
`padding-inline-start`, `inset-inline-end`) so your overrides mirror too.

## Supported rendered question types

The renderer currently supports these question types:

- `TEXT`
- `LONGTEXT`
- `NUMBER`
- `RADIO`
- `MULTIPLECHOICE`
- `SELECT`
- `DATE`
- `EMAIL`
- `PASSWORD`
- `BOOLEAN`
- `CONSENT`
- `RATING_STAR`
- `RATING_EMOJI`
- `RATING_NUMBER`
- `MULTIPLECHOISE_IMAGE`
- `MULTI_QUESTION_MATRIX`
- `POINT_SYSTEM`
- `PRIORITY_LIST`
- `INFO_PAGE`
- `UPLOAD_FILE`
- `UPLOAD_IMAGE`

For the output payload generated by `Form.answer()`, see [docs/answer-format.md](docs/answer-format.md). That document describes payload serialization, while the list above reflects the question types currently rendered by the browser UI.

Important payload notes:

- `EMAIL` answers are also copied into `feedback.profile` as `email`.
- `POINT_SYSTEM` answers are serialized as values such as `"Quality:60%"`.
- `MULTI_QUESTION_MATRIX` answers are grouped into a single JSON string entry.
- Required `MULTI_QUESTION_MATRIX` questions must have an answer in every row before the SDK allows submission.
- `INFO_PAGE`, `UPLOAD_FILE`, and `UPLOAD_IMAGE` render in the UI but do not currently create answer entries.

## Styling

Import the bundled stylesheet:

```ts
import "@magicfeedback/native/dist/styles/magicfeedback-default.css";
```

Or with plain HTML:

```html
<link
  rel="stylesheet"
  href="./node_modules/@magicfeedback/native/dist/styles/magicfeedback-default.css"
/>
```

You can override the main CSS variables without modifying the distributed file:

```css
:root {
  --mf-primary: #0f766e;
  --mf-primary-hover: #115e59;
  --mf-primary-light: #ccfbf1;

  --mf-text-primary: #0f172a;
  --mf-text-secondary: #475569;

  --mf-bg-primary: #ffffff;
  --mf-bg-secondary: #f8fafc;

  --mf-border: #cbd5e1;
  --mf-border-focus: #0f766e;

  --mf-radius-md: 0.5rem;
  --mf-shadow-md: 0 10px 20px rgba(15, 23, 42, 0.08);
}
```

For deeper customization, inspect `dist/styles/magicfeedback-default.css` and override the generated classes from your own stylesheet.

## QA and staging

Recommended setup for client review:

```ts
magicfeedback.init({
  env: "dev",
  debug: true,
  dryRun: true
});
```

This combination lets you load the survey, navigate questions, and inspect callbacks without creating real feedback records.

## Examples in this repository

- `examples/frontend/browser.html` - minimal browser integration
- `examples/frontend/browser_static.html` - live form plus local previews for all supported question types
- `examples/frontend/form.html` - embed the SDK inside an existing page layout
- `examples/frontend/embedded_in_form.html` - combine static inputs with SDK-managed questions
- `docs/answer-format.md` - exact payload format produced by `Form.answer()`

## Troubleshooting

If the form does not load:

- Confirm that `magicfeedback.init()` has been called.
- Confirm that the container id passed to `generate()` exists in the DOM.
- Check that you are using the correct `APP_ID`, `PUBLIC_KEY`, or `SESSION_ID`.
- Turn on `debug: true` to inspect SDK logs.
- Use `dryRun: true` when validating the flow before production rollout.
