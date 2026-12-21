# MagicFeedbackAI SDK Changelog

This document outlines the changes and updates made to the [@magicfeedback/native](https://www.npmjs.com/package/@magicfeedback/native) JS SDK.

We recommend keeping your SDK up-to-date to benefit from the latest features, bug fixes, and security improvements.

Please refer to the specific version number for detailed information.

## 🚀 [2.2.71] - 2026-12-21
- **Change (DD-1426):** with the email score line (`emailScoreSummary`), a new score picked from "Change answer" now moves the page that follows it: the survey's routes are evaluated again with the new score and, if they lead to another page, that page replaces the one on screen (same response, one history entry, Back goes to the rating page). Answers already typed for questions both pages share are kept. If the new score would end the survey, or leads to the same page, the page stays as it is.
- **Tests:** `test/scoreSummary.form.test.ts`.

## 🚀 [2.2.70] - 2026-12-18
- **Fix (DD-1418):** when Get Survey cannot be read (no network, no answer within 15 s, or a body that is not JSON such as a 502 page), the SDK tries once more after 1 s. If that fails too, `generate()` reports an error with the message `NETWORK_ERROR` through `onLoadedEvent`, instead of "No data for app <id>". An API refusal (JSON with `error`) is still passed on at once, without a retry. Exported as `NETWORK_ERROR` from `request.service`.
- **Tests:** `test/get-survey-network.test.ts`.

## 🚀 [2.2.69] - 2026-12-18
- **Style (DD-1372):** "Change answer" and the check of the chosen number use the survey's primary colour again (as in Nima's mockup, where it is the Gjensidige navy of the buttons). Reverts the colour change of 2.2.68.

## 🚀 [2.2.68] - 2026-12-18
- **Style (DD-1372):** "Change answer" and the check of the chosen number use the text colour (black) instead of the primary colour, as in Nima's mockup.

## 🚀 [2.2.67] - 2026-12-18
- **Change (DD-1372):** the email score line follows Nima's mockup: "Your rating: **N out of M** · Change answer ⌄" in small text on top of the follow-up page. "Change answer" opens a list of the scale (the question's end labels next to its lowest and highest number, or its per-number texts), the chosen one marked with a check; a pick is saved at once on the same session and the list closes. Keyboard: arrows, Home/End, Enter/Space, Escape; a click outside closes it. Replaces the native drop down of 2.2.66. Strings: `score.yourRating`, `score.outOf`, `score.change` in all supported languages (machine-translated outside es, da, no, sv, fi, de, fr, pt, ca); `score.chosen` removed.
- **Tests:** `test/scoreSummary.form.test.ts`.

## 🚀 [2.2.66] - 2026-12-18
- **Change (DD-1372):** the email score is now shown on the follow-up page, as asked. With `style.emailScoreSummary` on, a score link (`?<ref>=N&autoadvance=true`, number rating alone on its page) skips the rating page as before, and the next page opens with "You have chosen [N ▾] out of M." on top. Picking another number in the drop down saves it at once on the same session, with no confirmation. The page on screen stays as it is (MVP: the follow-up question does not change with the new score); Back shows the new score. Removed the 2.2.64 summary page, its "Change answer" / "Keep" buttons and the strings `score.change`, `score.keep`. New CSS `.magicfeedback-score-select`.
- **Tests:** `test/scoreSummary.form.test.ts`.

## 🚀 [2.2.65] - 2026-12-18
- **Fix (POINT_SYSTEM, DD-1107):** the unit next to each field ("Hours") had no size of its own and inherited a very large one; it now has the class `magicfeedback-point-system-unit`, body size and the secondary text colour. The option name is aligned to the start. "%" questions look as before.

## 🚀 [2.2.64] - 2026-12-18
- **Feature (DD-1372):** with the survey setting `style.emailScoreSummary` on, a score link (`?<ref>=N&autoadvance=true`, number rating alone on the first page) opens on "You have chosen N out of M." with a "Change answer" button instead of the scale. The score is stored on open, a new pick is sent to the same session (the API keeps the latest answer) and "Next" goes on with the questions that follow the new score. Setting off, no score in the link, other question types or a welcome message: nothing changes. Strings `score.chosen`, `score.change`, `score.keep` in all supported languages (machine-translated outside es, da, no, sv, fi, de, fr, pt, ca). New CSS `.magicfeedback-score-*` in `magicfeedback-default.css` (MagicSurvey copies it).
- **Tests:** `test/scoreSummary.form.test.ts`.

## 🚀 [2.2.63] - 2026-12-17
- **Feature (DD-1110):** random order per response. Multiple choice and Drop down options (`randomPosition`) keep one order for the whole response, also on Back and reload; the question's own list is no longer reordered in place. Drop down supports `randomPosition` (placeholder stays first, "Other" and exclusive answers stay last). Pages flagged `shuffleWithNearby` shuffle among the flagged pages next to them; the first and last page and pages with routes never move.

## 🚀 [2.2.62] - 2026-12-17
- **Feature (DD-1333):** conditions on a URL parameter of the survey link (`typeCondition: PARAMETER`, `questionRef` = parameter name, e.g. `Arbsted`). Works for jump rules (PAGE/FINISH/REDIRECT) and for show (ALLOW) / skip (NEXT) rules of a page. ALLOW rules with `matchAny` are one OR group ("any of").

## 🚀 [2.2.61] - 2026-12-16
- **Fix (POINT_SYSTEM, DD-1107):** "8 Hours left" now sits on its own line under the total (the total box is a flex row, so it ran into "0 / 40 Hours").

## 🚀 [2.2.60] - 2026-12-16
- **New (POINT_SYSTEM, DD-1107):** a point question can split another unit with its own total: `assets.pointUnit` (default `"%"`) and `assets.pointTotal` (default `100`), e.g. `"Hours"` / `40`. The respondent sees `32 / 40 Hours` and `8 Hours left`; Next is enabled only at exactly the total. Answer format: `"%"` keeps `"Label:60%"`, any other unit sends `"Label:12"` (no unit in the value). Existing questions (no assets) are unchanged. Strings: `pointSystem.errorTotal`, `pointSystem.left` in all supported languages (machine-translated).
- **Fix (POINT_SYSTEM):** going over the total no longer resets the field to the text "25%"; the field is clamped to what is left and the other fields keep their values.
- **Tests:** `test/renderPointSystem.test.ts`, the custom unit case in `test/form.test.ts`.

## 🚀 [2.2.59] - 2026-12-16
- **New (RATING_EMOJI, DD-1108):** an optional text under each smiley, from `assets.numberPlaceholders` (scale value → text, 13px, wraps). When any is set the min/max end labels are not shown; with none, nothing changes. Styles in `magicfeedback-default.css`.
- **Tests:** `test/renderRatingEmoji.test.ts`.

## 🚀 [2.2.58] - 2026-12-16
- **New (DD-1109):** the image of a question (`assets.general`) now shows above the question title for every type except Consent (it was under the title, with an inline `height: 400px`). A normal image shows whole, at most 60% of the screen height. An image more than 1.5x taller than wide (a long screenshot) shows as a capped preview that fades out, with a "Tap to see full image" button that opens a scrollable full-size viewer (Escape, the Close button or a tap outside closes it). Strings: `image.viewFull`, `image.close` in all supported languages. Styles in `magicfeedback-default.css`; `src/render/questionImage.ts`. Existing surveys with an image get the new position.
- **Tests:** `test/questionImage.test.ts`.

## 🚀 [2.2.57] - 2026-12-15
- **Fix (SLIDER, DD-1105):** in `magicfeedback-default.css` the low end label now sits under the start of the scale (it was centred in its third), and an empty middle label no longer takes a cell or, on narrow surveys, a row.

## 🚀 [2.2.56] - 2026-12-15
- **New (SLIDER, DD-1105):** a numeric question the respondent answers by dragging a handle along a scale (`assets`: `min`, `max`, `step`, `minPlaceholder`, `maxPlaceholder`, `middlePlaceholder`, `startValue`, `showValue`). The handle is a `role="slider"`, not an `<input type="range">`, so a tap on the track does nothing. Untouched, it sends no answer; `startValue` starts it at a position. Answer: `["70"]`. An optional answered slider has "Clear answer". Strings: `slider.*` in all supported languages. Styles in `magicfeedback-default.css`.
- **Security (DD-1106):** Info page and welcome message HTML is now sanitized in the survey (DOMPurify). Iframes are kept only from https YouTube /embed/, youtube-nocookie /embed/ and player.vimeo.com/video/; `<video>`/`<source>` only with an https `src`. Scripts, event handlers like `onerror` and `javascript:` links are removed; links keep `target`. This replaces the 2.2.55 note "No sanitizer change". The thank-you screen already renders plain text (`textContent`), so it needed no change. See `src/render/infoPageHtml.ts`.
- **Tests:** `test/renderSlider.test.ts`, the SLIDER cases in `test/form.test.ts`, `test/infoPageSanitize.test.ts`.

## 🚀 [2.2.55] - 2026-12-14
- **Style (DD-1106):** an iframe or `<video>` inside the HTML of an Info, welcome or thank-you page now fits the width of the screen (16:9 for iframes). No sanitizer change: the HTML was already rendered as written.
- **New (piping, DD-1111):** a question's title and description can show an earlier answer with `{{ref}}` or `{{ref|fallback}}`, e.g. "You said you were {{q3}}, why?". Choice answers show the label in the survey language, several choices are joined with ", ". An unanswered or unknown ref shows the fallback, or nothing. Only answers from earlier pages count. Rendered as text, never HTML. See `src/models/piping.ts`.
- **Tests:** `test/infoPageVideo.test.ts`, `test/piping.test.ts`.

## 🚀 [2.2.54] - 2026-12-14
- **Fix (DD-1188):** the score sent before the welcome message no longer makes `onLoadedEvent` report `resumed` when "Start" is pressed, so the survey does not show "Welcome back" for a first visit.

## 🚀 [2.2.53] - 2026-12-14
- **Fix (score link with a welcome message, DD-1188, Gjensidige):** a Quick answer link (`?<ref>=N&autoadvance=true`) on a survey with a welcome message now stores its score when the page opens, not only after "Start". Closing the page on the welcome message no longer loses the score. "Start" and the rest of the survey update that same response, as without a welcome message.
- **Tests:** `test/urlAutoAdvance.form.test.ts`.

## 🚀 [2.2.52] - 2026-12-09
- **New (save and continue later, DD-1097, Dawn Capital):** with the generate option `saveForLater: true` (the hosted survey link; popups never pass it) and `style.saveForLater` on the survey, `form.saveForLater()` stores the page on screen even with required questions empty and returns `{sessionId, answered, total, resumeUrl}` (the current link plus `?resume=<session>`). Coming back with that link, on the same browser (localStorage) or on a campaign link, the SDK asks `GET /sdk/feedback/resume`, rebuilds the pages already answered with their answers (Back works) and opens on the first page left to answer (a required question still empty, or a page with no saved answer); answers saved for pages further on are filled in as those pages come; `onLoadedEvent` then carries `resumed: {sessionId, answered, total, questionNumber}`. Every row of such a survey carries the `save-for-later` metadata, so the API runs "new feedback" actions on Submit only. Nothing to resume (expired, submitted, older API) starts fresh. Follow ups are not asked again; priority lists, MaxDiff and uploads come back empty. Internal: the next-page logic of `renderNextQuestion` is now `nextShownPage()`.
- **Tests:** `test/saveForLater.form.test.ts`.

## 🚀 [2.2.51] - 2026-12-09
- **New (conditions on one question of a screen, DD-1094, Dawn Capital):** a route with `typeCondition: "QUESTION"` shows (`ALLOW`) or skips (`NEXT`) only the question in its `targetQuestionRef`, with the same operators and AND logic as a page's `PRECONDITIONAL` rules, against earlier answers. A hidden question is not rendered, is not required and sends no answer; a screen with every question hidden is skipped. Page rules apply first and ignore question rules. Going back and changing the answer shows or hides the question again. SDKs before this version ignore QUESTION rules and always show the question.
- **Tests:** `test/questionConditions.test.ts`.

## 🚀 [2.2.50] - 2026-12-09
- **Release fix:** 2.2.49 on npm was packed from an old `dist` and is missing the searchable multi-select dropdown (DD-1095) listed below; `rowsFrom` (DD-1094) is in it. 2.2.50 ships both. Publishing now always builds first (`prepublishOnly: npm run build`).

## 🚀 [2.2.49] - 2026-12-09
- **New (matrix rows from an earlier answer, DD-1094, Dawn Capital):** a matrix with `assets.rowsFrom` (the ref of an earlier question) only shows the rows picked in that question: the intersection of its own rows (`options`) and that answer, compared without case or surrounding spaces. Translated rows (`optionLabels`) are filtered by the same positions. With no row left, or no answer to that question, the matrix is not shown: it is not required and sends no answer, and a screen left with no question is skipped. Going back and changing the source answer filters again. A required filtered matrix only asks for the rows it shows. `previewQuestion` / `previewPage` show every row; dynamic (AGENT) surveys are unchanged. New `PageNode.allQuestions` keeps the page's full list; `PageNode.questions` is what is shown.
- **Feature (searchable multi-select, DD-1095, Dawn Capital):** a Multiple choice question with `assets.display = "dropdown"` shows its options as a searchable dropdown where several can be picked: chips in the field, type to filter (case and accent blind), arrow keys / Enter / Space / Backspace / Esc, a full-height sheet on phones. Max answers, exclusive answers, "Other" and random order work as in the checkbox list. The answer is held by the same hidden checkboxes (name, value, classes), so answers, Back, conditions and analytics don't change. Optional `assets.searchPlaceholder`. New strings `multiSelect.*` in every survey language. Without `display` nothing changes.
- **Tests:** `test/matrixRowsFrom.test.ts`, `test/renderChoiceDropdown.test.ts`.

## 🚀 [2.2.48] - 2026-11-26
- **Fix (follow up language, DD-495, FCK):** the follow up request now carries `lang`, the language the survey is shown in. Closed answers are sent in the survey's base language, so on the English version of a Danish survey the AI follow up came back in Danish. The API uses it to tell AI Events the language to write in.
- **Fix (matrix rows, DD-495, FCK):** a matrix shows its rows in the survey language when the API serves `assets.optionLabels` (translated rows, aligned with `assets.options`). The radio names and the stored answers keep the base-language rows, so reports, routes and required checks are unchanged. Without `optionLabels` nothing changes.
- **Tests:** `test/renderMatrix.test.ts`, `test/followup-context.test.ts`.

## 🚀 [2.2.47] - 2026-11-26
- **Fix (condition order, DD-483):** a page's jump rules are now checked in the order set in the Admin (`position`), then by created date for rules never reordered; the DIRECT ("Always" / "Otherwise") rule is always last. Before, only the created date counted, so with two rules that both match, the Admin order was ignored.
- **Fix (long words):** a long word or URL with no spaces in a question title, subtitle or info / start message now wraps to the next line instead of running off the card (Lemu: an info page with "Hehehe…" was cut on the right). `overflow-wrap: break-word`, so only a word that does not fit is broken and nothing in a flex row gets narrower.

## 🚀 [2.2.46] - 2026-11-24
- **Change (follow up, DD-281):** the follow up of an open question (TEXT/LONGTEXT) is asked for while the respondent types: after 800 ms without a key (`FOLLOWUP_PREFETCH_IDLE_MS`) or when they leave the field. Next uses that result when it was asked for the final answer (waiting for it if still in flight), so the ~1 s wait after Next is gone; otherwise it asks on Next as before. Same request body (V3 and V4), nothing for empty answers, at most one request in flight per question. Other question types with follow up are unchanged.
- **Tests:** `test/followup-prefetch.form.test.ts`. Manual page: `examples/frontend/followup-prefetch-mock.html` (API stubbed, 1 s follow up).

## 🚀 [2.2.45] - 2026-11-23
- **Fix (dynamic surveys, email):** an email field in an AGENT survey now refuses text that is not an email address (`test@invalid` used to be accepted and sent to the AI), with the same check as a static survey (`validateEmail`). The message ("Please enter a valid email address.", new `message.invalidEmail`, translated) shows under the field with `data-code="INVALID_EMAIL"`, `role="alert"` and `aria-invalid` on the field, and goes away when the visitor types. New option `invalidEmailMessage` overrides it.
- **Fix (dynamic surveys, base questions):** the agent API sends a survey question without its assets, so the end labels of a scale, `exclusiveAnswers`, `minOptions` and the rest set in the Admin were lost in AGENT mode. The SDK now takes them from the survey's own question with the same ref (the `questions` of Get Survey); type, title and options stay as the agent sent them, and a question the SDK re-typed keeps its own assets.
- **Fix (dynamic surveys, exclusive answers):** with the assets back, picking an exclusive answer ("No, thanks") unchecks the others, as in a static survey. It is also sent alone if other options were left checked, and a required question with `minOptions` is refused unless enough options or an exclusive one are picked (parity with `Form.send`).
- **Change (dynamic surveys, validation messages):** the "required" message (and the new email one) goes under the field (`magicfeedback-error--field`) instead of above the question. Rate limit and server errors keep their place.
- **New (dynamic surveys, counter):** `total` is still `maxTurns - 1` (unchanged for existing hosts), but it is the most questions the agent may ask, not how many it will ask: a survey said "of 11" and ended at question 8. `AgentForm` now has `totalIsEstimate: true` and `isDynamic: true`, and every event that carries `total` (`onLoadedEvent`, `beforeSubmitEvent`, `afterSubmitEvent`, `onBackEvent`) carries both flags, so a host can hide the total.
- **Tests:** `test/agentForm.validation.test.ts`.

## 🚀 [2.2.44] - 2026-11-18
- **New (dark mode step 1, DD-238, Danske Spil):** a survey whose Style has a dark `boxBackgroundColor` (or `backgroundColor` when there is no box) now renders with a dark palette instead of black text and white answer boxes. The SDK puts `data-mf-mode="dark"` on the container (WCAG luminance below 0.2), the stylesheet swaps every `--mf-*` color token and sets `color-scheme: dark`, and the Style's own dark colors are kept for the card and answer boxes. Light Styles render exactly as before (pixel-identical).
- **New (option):** `generate(selector, {mode: "light" | "dark" | "auto"})` (and `previewQuestion(..., {mode})`) lets the host force the palette; `"auto"` (default) follows the Style.
- **Change:** the hard-coded colors left in the stylesheet and render code (white text on primary, stars, modal, overlay, point-system error, priority-list arrows) now use tokens (`--mf-on-primary`, `--mf-star`, `--mf-star-empty`, `--mf-overlay`, `--mf-shadow-modal`, `--mf-danger-text`, `--mf-text-strong`, `--mf-tint-base`). The priority-list modal carries the container's palette and brand color when it moves to `<body>`.
- **New (Style `dark` block, DD-239/DD-240):** in dark mode the SDK reads the Style's optional `dark` object (same keys as the Style): its `boxBackgroundColor` / `backgroundColor` (only when dark) for the card and answer boxes, and its `primaryColor` (or `buttonPrimaryColor`) as the brand color. Without it, the Style's own colors if already dark, else the default dark tokens. Ignored in light mode.
- **Tests:** `test/colorMode.test.ts`.

## 🚀 [2.2.43] - 2026-11-17
- **Fix (host page styles, DD-180, ATP):** `magicfeedback-default.css` no longer restyles the host page. Its bare element rules (`h2`, `p`, `input`, `textarea`, `select`, `.error` inputs, the RTL `select`/`input` rules and the reduced-motion `*` rule) now only apply inside `.magicfeedback-container`, the `previewQuestion()` host (which now gets the class `magicfeedback-preview`) and the priority-list modal. They are wrapped in `:where()`, so their specificity is unchanged and the survey renders exactly as before (preview of every question type is pixel-identical). Hosts that relied on our global `p`/`h2`/input styles for their own markup lose them.
- **Tests:** `test/defaultCssScope.test.ts` fails on any unscoped selector.

## 🚀 [2.2.42] - 2026-11-13
- **New (end screens, DD-29):** a survey can have more than one end screen. A `FINISH` route whose `transitionDestiny` is the id of one of `style.endScreens` (`[{id, message}]`, served by the API in the survey language) ends on that screen; `FINISH` without destiny, or with an id that is not in `style.endScreens`, keeps the default one. The completion `afterSubmitEvent` carries `endScreen: {id, message} | null`, the completion push adds the metadata `end-screen` (the id), and with `addSuccessScreen` the SDK shows the screen's message as text. Surveys without end screens are unchanged.
- **Tests:** `test/form.test.ts` ("Form.finish end screens").

## 🚀 [2.2.41] - 2026-11-11
- **New (subtitle alignment, Matas):** a question subtitle takes `assets.subtitleAlign: "left" | "center" | "right"`, set inline on `.magicfeedback-sublabel`.
- **Change (default):** without the asset the subtitle is now **left-aligned**, like the title. Before it had no alignment and took the host's, so in MagicSurvey (`.App { text-align: center }`) every subtitle was centered. Surveys that want it centered must pick "center" in the Admin.
- **Tests:** added `test/subtitleAlign.test.ts`.

## 🚀 [2.2.40] - 2026-11-10
- **New (star colour, DD-116):** `RATING_STAR` takes `assets.starColor: "yellow" | "primary"`. With `"primary"` the filled and hovered stars use the survey's primary colour (`var(--mf-primary)`), painted inline with `!important` so it also wins over the yellow rules in MagicSurvey's and the popup's stylesheets. Without the asset (or with `"yellow"`) nothing changes.
- **Tests:** `test/ratingStar.test.ts` covers the default, `"yellow"`, `"primary"` and hover.
- **Fix (Yes/No conditions, DD-117):** a route on a `BOOLEAN` question saved with a translated option (e.g. `"Ja"`/`"Ingen"` after a machine translation or a default-language swap in the Admin) now matches. `renderBoolean` always submits `"Yes"`/`"No"`, so those routes never matched and every respondent went on to the next page. The route value is mapped by its position in the question's options (`value` or, when another language is served, `baseValue`): first = `"Yes"`, second = `"No"`. Applies to LOGICAL and PRECONDITIONAL routes; routes saved as `"Yes"`/`"No"` and other question types are unchanged.
- **Tests:** added `test/booleanRoutes.test.ts`.
- **New (Catalan):** every string the SDK renders is translated into Catalan (`ca`), which is now in `SUPPORTED_LANGUAGES`. Catalan is not an official EU language; it was asked for in the v2.2.29 review of the survey language picker. `ca-ES` resolves to `ca`.
- **Tests:** a form renders in Catalan; `ca-ES` → `ca`.

## 🚀 [2.2.39] - 2026-11-04
- **New (EU languages, DD-67):** every string the SDK renders (placeholders, buttons, upload hints, priority list, validation messages and the email @ button and hint) is translated into all 24 official EU languages. New: Bulgarian (`bg`), Czech (`cs`), Greek (`el`), Estonian (`et`), Irish (`ga`), Croatian (`hr`), Hungarian (`hu`), Lithuanian (`lt`), Latvian (`lv`), Maltese (`mt`), Romanian (`ro`), Slovak (`sk`) and Slovenian (`sl`). Italian, Dutch and Polish only had yes/no and the priority list; they are now complete (their existing strings are unchanged). All 16 are in `SUPPORTED_LANGUAGES`. Machine-translated, pending review by native speakers.
- **Tests:** `test/i18n.test.ts` checks every supported language keeps the English `{tokens}` and `@`, and renders a form in each new language; `test/surveyLang.test.ts` covers regional tags of the new languages (`el-GR`, `ga-IE`, `mt_MT`…).
- **New (`INVALID_EMAIL` submit error):** an email field whose text is not an email address now makes `send()` report `SubmitError("INVALID_EMAIL", "Invalid email")` in `afterSubmitEvent`. Before, the invalid email made the page's answers be thrown away and the required check then said `REQUIRED` / `"No response"`, so a popup told the visitor to answer a question they had answered. With an optional email it was worse: the page was sent without any of its answers. Hosts that read `error.code` can show their own text (the popup SDKs show "Please enter a valid email address."); hosts that match on `"No response"` see a different message for this case only.
- **Tests:** `test/submitErrors.form.test.ts` covers a required and an optional email with a typo, a valid email, and fixing the email after the error.
- **Fix (`EMAIL` @ hint):** the hint under the @ button is left-aligned (`text-align: start`), like the labels. In a host that centers its content (MagicSurvey) it was centered under the field.

## 🚀 [2.2.38] - 2026-11-03
- **New (`EMAIL` @ shortcut, DD-47):** in an email field, `Option/Alt + 2` types `@` at the cursor, in every survey. On a Danish Mac/iPad keyboard @ is `Option + '`, so visitors used to Windows (`AltGr + 2`) couldn't find it. Only `Alt + 2` without `Ctrl`/`Cmd` is caught, so Windows `AltGr + 2` (reported as `Ctrl + Alt`) keeps typing @ as before. If the browser still types the `Option + 2` character after the key is cancelled, that character is dropped.
- **New (`EMAIL` @ button):** `assets.atButton: "outside" | "inside"` adds an @ button next to the field (round, dark) or inside it at the end (small, grey), with a hint below ("Tryk på @ for at indsætte symbolet i din e-mailadresse"). Tapping it inserts @ at the cursor and keeps the focus in the field. Without the asset nothing changes. The hint and the button label are translated in the 11 full languages (`email.atHint`, `email.atButton`).
- **Change (renderers):** a renderer can return a `container` that goes into the question instead of its `element` (the email @ wrapper). The input keeps the id, name, value, `required` and `.magicfeedback-input`.
- **Styles:** `magicfeedback-default.css` has the rules for `.magicfeedback-email-container`, `.magicfeedback-email-row`, `.magicfeedback-email-inset`, `.magicfeedback-email-at` and `.magicfeedback-email-hint`. Integrations that ship their own copy of the CSS need the same rules (MagicSurvey does).
- **Tests:** added `test/renderEmail.test.ts`.

## 🚀 [2.2.37] - 2026-10-30
- **New (typed submit errors):** the `error` that `afterSubmitEvent` receives from `send()` / `finish()` is now a `SubmitError` with a `code`. `REQUIRED` means a required question, matrix row, minimum of options or MaxDiff pick is unanswered. `SEND_FAILED` means `sdk/feedback` returned no session (HTTP error or network). `NO_PAGE` means the history has no current page. Before this, an empty required question and a request the API didn't save were both a bare `"No response"`, so a host that reads it as "required" told the visitor to answer a question they had answered. The messages don't change (`"No response"`, `"No page found"`), so integrations that match on the text keep working. The error is an `Error` either way, and the `code` is read with duck typing (`error?.code`); `SubmitError` is not added to the public API.
- **Change (`finish()`):** when the completion push isn't saved, both `afterSubmitEvent` calls (before the throw and from the `catch`) carry the same `SubmitError("SEND_FAILED")` object. The first one used to be a plain string. The message now has the real app id, instead of the literal `${this.appId}` it threw before.
- **Tests:** added `test/submitErrors.form.test.ts`.

## 🚀 [2.2.36] - 2026-10-27
- **New (`RADIO` in a row):** `assets.direction: "row"` shows a single choice question as one row of equal boxes (radio on the left, label on the right). It turns into the usual vertical list on a phone (window under 600px) or when the question can't give each option 120px, and back when there is room. The "other" text field goes on its own line below. Without `assets.direction` (every existing question) or with `"column"` nothing changes: the `direction` the renderer receives falls back to `"row"` for every type, so the check reads the asset itself.
- **New (`RATING_NUMBER` texts per number in a row):** a horizontal rating with `numberPlaceholders` now shows each number's text above its chip (they were only a tooltip). `assets.numberPlaceholdersPosition: "bottom"` puts them below. The texts are labels for the same input, so clicking one answers. The min/max caption is left out, since the first and last texts already say it (a number without its own text falls back to the min/max text, as in the vertical layout). The row stacks below 72px per chip instead of 44px, and stacked it shows each text inside its chip, like the vertical layout. Empty texts (`{"1": ""}`) count as none. The legacy rating (Club Matas) keeps the tooltip.
- **New (`RATING_NUMBER` min/max caption position):** `assets.minMaxPlaceholderPosition: "top" | "bottom"` puts the min/max caption of a horizontal rating above or below the numbers, with an inline `order` so it also wins over MagicSurvey's own CSS (which puts it above). Unset keeps each stylesheet's place.
- **Styles:** `magicfeedback-default.css` has the rules for `.magicfeedback-radio--row`, `.magicfeedback-rating-number-option-caption` and `.magicfeedback-rating-number-scale-labels--top/--bottom`. Integrations that ship their own copy of the CSS need the same rules (MagicSurvey does).
- **Tests:** added `test/choiceDirection.test.ts`.

## 🚀 [2.2.35] - 2026-10-20
- **New (Get Survey handoff, MF-3177):** `getForm` / `getSessionForm` first look for `window.__MAGICFEEDBACK_PRELOADED_INFO__` (`{url, parameters, body}`). The MagicSurvey bootstrap sets it after making Get Survey itself, because it needs the `frontend.version` from the response to pick the frontend version to load. When `url` is exactly the request this SDK would make (language included) and `parameters` equals its `x-magicfeedback-parameters`, the body is used instead of asking again, and the object is removed, so it is used only once. Anything else goes to the network as before, and so does a body that is not JSON. Without the object nothing changes. Effect: one Get Survey request per survey load instead of two.
- **Tests:** added `test/preloaded-info.test.ts`.

## 🚀 [2.2.34] - 2026-10-20
- **Fix (`?autoadvance=true`):** the prefilled first page was shown for a moment, with the answer checked, before the next page replaced it. It is now sent as soon as it loads, hidden and without the 300ms delay, so the visitor lands on the next page. `onLoadedEvent` comes with `loading: true` and a new `autoAdvancing: true` so the host keeps its loader until `afterSubmitEvent`; it is `false` (and `loading: false`) in every other case, as before. If the send fails, the page is shown so the visitor can send it. Picking an option keeps its 300ms delay.
- **Tests:** `test/urlAutoAdvance.form.test.ts` covers the hidden page, the loading flag and a failed send.

## 🚀 [2.2.33] - 2026-10-19
- **New (`?autoadvance=true`):** a link that prefills the first question (`?<ref>=<value>`) and adds `autoadvance=true` (or `1`) sends the first page on its own 300ms after it is shown, as if the visitor had picked the option, so the answer is stored even if they leave. Only the first page, once per load, only with a single question on it and only when the URL value matched an option; with a welcome message it happens after "Start", and "Back" never sends it again. Without the param nothing changes. Used by the Quick answer email links of the admin panel.
- **Fix (`RATING_STAR` prefill):** a score prefilled from the URL checked the radio but showed five empty stars, and hovering in and out cleared it. The stars now show the score and go back to it after a hover.
- **Tests:** added `test/urlAutoAdvance.form.test.ts` and `test/ratingStar.test.ts`.

## 🚀 [2.2.32] - 2026-10-16
- **New (follow up context, MF-2820):** the follow up request (`sdk/followUpQuestion`) now carries `previousAnswers` (`[{title, answer}]`, earliest first: what the respondent already answered, earlier follow ups included, never the question being followed up) and `upcomingQuestions` (`[{title}]`, soonest first: the questions on the route the respondent will actually take). With them the API asks `/v4/survey/followup`, so the follow up no longer asks what was already answered or what a later question asks. `answer` is a string, a boolean for a Yes/No question, or a list of strings (matrix rows as `"row: value"`). Left out of `previousAnswers`: blank answers, `INFO_PAGE`, `PASSWORD`, `EMAIL`, `CONTACT`, uploads and `MAX_DIFF`. `upcomingQuestions` stops after a page whose way out depends on its own answers and before a page whose preconditions depend on a question not answered yet; a question served over several pages (`MAX_DIFF`) is listed once.
- **Requires** the API with MF-2846 (MagicFeedback_API#508). An older API rejects the two fields with `422` and the survey gets no follow up (it keeps going).
- **Change:** `PageGraph.findRoute()` returns the route out of a page without following it; `getNextPage()` uses it.
- **Tests:** added `test/followup-context.test.ts`.

## 🚀 [2.2.31] - 2026-10-08
- **Fix (auto-advance):** on a page with a single `BOOLEAN`, `RADIO`, `RATING_NUMBER`, `RATING_STAR`, `RATING_EMOJI`, single-choice `MULTIPLECHOISE_IMAGE` or `CONSENT` question, picking an option sent the page in the same instant, so the option was never seen checked and the page seemed to jump on its own (reported on iOS with the native popup: tapping "Nej" moved on straight away). The page is now sent 300ms (`AUTO_ADVANCE_DELAY_MS`) after the pick, with the option checked in the meantime. Picking another option within that window restarts it and only the last pick is sent, once. Nothing is sent if the page is gone by then ("Back", a new page), if "Next" was pressed inside the window, or while the page is already being sent. Keyboard selection waits the same window. The "skip" checkbox of a text question follows the same rule. Enter on a text field still sends right away. All of it lives in the new `src/utils/autoAdvance.ts`. In AGENT mode the turn lock (`busy`) is unchanged and the submit button drops a pending auto-advance. The 400ms ghost tap guard is unchanged.
- **New (`assets.autoAdvance`, per question):** `false` turns off the auto-advance of that question: picking an option (or the "skip" checkbox) no longer sends the page and the visitor presses "Next". Missing or `true` keeps the current behaviour, so existing surveys don't change, and `true` never adds auto-advance to a type that doesn't have it. Enter in a `TEXT` field still sends. With `addButton: false` the integration must show its own "Next" (the web and native popups already do).
- **Fix (`Form.finish`):** every survey with `addSuccessScreen` logged `Form "null" not found.` when it finished, because the answers were scraped again after the form had been replaced by the success screen. The completion push now carries no answers (the last page's answers already went with `send()`), only `completed`, `sessionId` and the metadata. The "not found" log names the element id.
- **New (`MAX_DIFF`):** best-worst question type. A table with a "most" and a "least" radio column per item; each screen of a multi-screen design is its own page (`assets.setIndex` / `setCount`, optional "Block k of n"). Answer: `[JSON.stringify(MaxDiffSet[])]` with `{set, shown, best, worst}`, carrying every screen answered so far. Headers translated into the 11 languages (`assets.bestLabel` / `worstLabel` override them). See `docs/answer-format.md`.
- **New (`autofocus`, `generate()` option):** puts the cursor in the first question of a page when it is a text field (`TEXT`, `LONGTEXT`, `EMAIL`, `NUMBER`, or the first field of `CONTACT`). `"always"` also focuses the first page as soon as it is rendered; `"navigation"` only after "Start", "Next" or "Back". A page that starts with any other question type is left alone, the focus never moves away from an editable field outside the survey, and it is applied after the lifecycle hook (`onLoadedEvent` / `afterSubmitEvent` / `onBackEvent`), so an integration that keeps the questions inert while a page loads releases them first. Missing or `false` keeps the current behaviour. The logic lives in `src/utils/autofocus.ts`. Not applied in AGENT mode.
- **New (`Form.focusFirstQuestion()`):** the same focus on demand, for integrations that show the survey later than it is rendered (a popup revealed once painted). Returns whether the focus moved.
- **Tests:** added `test/autoAdvance.test.ts` (including `assets.autoAdvance`), `test/autofocus.test.ts`, `test/autofocus.form.test.ts`, auto-advance cases in `test/form.test.ts` and `test/agentForm.test.ts`, plus the `finish` and `MAX_DIFF` cases.

## 🚀 [2.2.30] - 2026-10-02
- **New (`RATING_NUMBER`, Club Matas):** surveys whose product id contains "matas" (case-insensitive, e.g. `MATAS_DEMO_GENERAL`) get the rating as it was before the August redesign (2.2.5). On a phone (window under 600px, decided at render time) the scale is a full-width list and the min/max text sits inside its option (`10 = Very likely`), with no separate labels; on desktop it is the row with its caption. Numbers are not bold, set inline so it holds with any stylesheet, and the row never stacks by container width. The element gets `magicfeedback-rating-number--legacy`. Every other product keeps the current rating. The double-tap guard stays on for everyone.
- **Change:** `RenderContext` carries `productId` (from the `product` passed to `renderQuestions`).
- **Tests:** legacy cases in `test/ratingNumber.test.ts`.

## 🚀 [2.2.29] - 2026-10-01
- **Fix (`RATING_NUMBER`):** stacking a row into a column (2.2.27) changed the question's height from inside its own `ResizeObserver` callback, so browsers fired a `ResizeObserver loop completed with undelivered notifications` error on every stacked render (the dev overlay in MagicSurvey, a console error in production, noise in any error tracker). The switch now runs on the next animation frame and only a width change triggers it. Layout and behaviour are unchanged.
- **Tests:** frame scheduling cases in `test/ratingNumber.test.ts`.

## 🚀 [2.2.28] - 2026-10-01
- **Fix (`RATING_NUMBER`):** when a row stacked into a column (2.2.27), integrations that ship their own CSS instead of `magicfeedback-default.css` (MagicSurvey) showed both sets of min/max labels: the one-line caption and the above/below labels. The SDK now sets their visibility inline, so exactly one set shows whatever stylesheet is used. The CSS-only rule is gone.
- **Tests:** a case in `test/ratingNumber.test.ts` checks the labels with no stylesheet loaded.

## 🚀 [2.2.27] - 2026-10-01
- **Fix (ghost taps):** a double tap on "Start" or "Next", or a second tap on an option that auto-advances, landed on the new page and answered whatever sat under the finger. On the Club Matas NPS that was the 0, since "Start" sits right on top of it. For 400ms after a page is shown (first page, next page, follow up, back, and each agent turn) pointer clicks inside the questions are ignored. Keyboard activation is never blocked. Nothing changes visually.
- **Fix (`RATING_NUMBER`):** a row that can't give every option at least 44px of width (an 11-point NPS on a phone left 24px chips, easy to hit the wrong number) now stacks into the bare column layout, with the min/max labels above and below. It follows the width of the question itself (`ResizeObserver`), not the window, and goes back to a row when there is room. `order` is kept (`rtl` stacks 10 at the top). Inputs, their order and a checked answer are untouched; per-option texts stay as tooltips. Without `ResizeObserver` the row renders as before.
- **Tests:** added `test/ghostTapGuard.test.ts`, `test/ratingNumber.test.ts` and a double-tap case in `test/form.test.ts`.

## 🚀 [2.2.26] - 2026-09-29
- **Fix (`MULTI_QUESTION_MATRIX`):** in a narrow container (a pop-in, a sidebar) the matrix was a table cut off at the side. The stacked layout was only chosen when the *window* was under 600px. The matrix now follows the width of its own container (CSS container query): under 600px every statement becomes its own question with its options stacked as cards underneath, and it goes back to a table when there is room. The answer and the radio names are unchanged.
- **Accessibility:** every matrix radio now has its own label with the option text (visually hidden while the matrix is a table).
- **Tests:** added `test/renderMatrix.test.ts`.

## 🚀 [2.2.25] - 2026-09-25
- **Fix (`Form.back`):** on the first page, "Back" emptied the survey. The history only held that page, so `back()` rolled it out and left a blank form with no way forward. `back()` now does nothing until there is a previous page, and the back button is hidden (`hidden` attribute) while there is none. It shows again as soon as the visitor moves on. `magicfeedback-default.css` keeps the submit button on the right while the back button is hidden.
- **New feature (multi-language surveys):** the SDK asks for one language with `?lang=` on `GET /sdk/app/{id}/{key}/info`, `GET /sdk/app/session/{id}/info` and `getQuestions()`. Order: `generate(selector, {lang})`, then `init({lang})`, then the browser / webview language (`navigator.languages`). Codes are normalized to two lowercase letters (`es-ES` → `es`, `nb` → `no`).
- **New:** every `POST /sdk/feedback` (`Form.send()` and the top-level `send()`) carries `lang`, so the API records the `language` metric on each call.
- **New:** answers are rewritten to the survey's default language before validation, routing and submit, using the `baseValue` the API sends by index (RADIO, MULTIPLECHOICE, MULTIPLECHOISE_IMAGE, SELECT, PRIORITY_LIST, POINT_SYSTEM and matrix columns). Free text and `extra-option-*` answers are untouched. URL prefills written in the default language select the translated option.
- **Fix:** `formData.lang[0]` is the survey default, not the shown language. SDK copy, RTL direction and rendering now use the shown language (`servedLang` from the API when present, else the requested one if supported, else `lang[0]`). New `form.getLang()` returns it. `onLoadedEvent` also receives it as `lang`.
- **Change:** the form cache key in localStorage is now `magicfeedback-{appId}-{lang}`.
- **Tests:** added `test/surveyLang.test.ts` and `test/form-lang.test.ts`, and a first-page back case in `test/form.test.ts`.
- **Example:** `examples/frontend/surveyxact_popin.html` runs the survey inside a SurveyXact pop-in once the visitor accepts its terms (Ok), styled like the pop-in's own buttons.

## 🚀 [2.2.24] - 2026-09-21
- **Fix (follow ups):** an optional follow up left blank threw "No answers provided" and trapped the visitor on the page. The follow up now checks the answer of its own question, is skipped when there is nothing to follow up on, and a failing follow up request no longer blocks the survey.
- **Fix (routing):** conditions written against the original questions never matched after a follow up page, so every page with a follow up fell through to the next page by position (matrix conditions included). `PageNode` now keeps an `origin` reference and the route is resolved from it and its stored answers.

## 🚀 [2.2.23] - 2026-09-18
- **Fix (`Form.generate`):** the `localStorage.setItem` that caches the fetched form data is now wrapped in `try/catch`, matching the guards `AgentForm` already had. Any environment where storage access throws — Safari private mode, "block all cookies", a partitioned third-party iframe — made the whole `generate()` call reject, so the survey never rendered. The cache write is now best-effort and logged; the survey renders and submits normally without it.

## 🚀 [2.2.22] - 2026-09-14
- **New feature (i18n):** All SDK-rendered copy is now translated into the 11 product languages: `en`, `da`, `fi`, `no`, `sv`, `es`, `pt`, `fr`, `de`, `ar` and `bn`. German, Portuguese and French were previously missing from the input placeholders, the point-system error and the upload copy, and fell back to English.
- **New module (`services/i18n.ts`):** Single translation table behind `t(language, key, params)`. The copy used to live in three disconnected places (`services/placeholder.ts`, `render/helpers.ts` and a dict inlined in `render/renderPriorityList.ts`), each supporting a different language list, so the same survey could show a translated priority list next to an English placeholder.
- **New:** Regional tags now resolve instead of falling back to English — `es-ES`, `pt_BR`, `nb-NO`, `zh-Hans` map to `es`, `pt`, `no`, `zh`.
- **New:** Default button labels (`Send` / `Back` / `Next` / `Go!`) and the success, blocked, required and rate-limit messages are translated per integration language, in both standard and AGENT mode. Values set explicitly via `generate()` options still win.
- **Fix (`bn`):** Bengali input placeholders were a truncated fragment ("এখানে আপনার") for answer, number, email, date and password; they are now complete sentences.
- **Improvement:** The `RATING_NUMBER` radiogroup `aria-label` is translated instead of the hardcoded "Rating".
- **Partial locales:** `it`, `nl`, `pl`, `ru`, `ja`, `zh`, `ko` keep the yes/no labels and priority-list copy they already had; every other key falls back to English, exactly as before.
- **New feature (RTL):** Arabic surveys now render right to left. The SDK stamps `dir` (and `.magicfeedback-rtl`) on its container via `applyDirection()` in standard, AGENT and preview flows, and on the priority-list modal, which is portaled to `<body>` and therefore outside the container's subtree. Non-RTL languages are explicitly marked `ltr` so a container reused by a second survey is never left flipped.
- **Styles:** `magicfeedback-default.css` (and the legacy `index.css`) now use logical properties — `text-align: start/end`, `padding-inline-*`, `border-inline-start`, `inset-inline-end`, `margin-inline-*` — which are identical under LTR and mirror on their own under RTL. A new RTL section covers the few rules that have no logical form: the select caret (`background-position`), the slide-in keyframe, and LTR text direction for `email` / `url` / `number` / `tel` / `date` / `time` inputs.
- **Fix (`SELECT`):** the empty option's label was the hardcoded English "Select an option"; it is now translated.
- **Fix (`POINT_SYSTEM`):** the running total ("0 / 100 %") is digits and neutral characters only, so the bidi algorithm reordered it to "% 100 / 0" in an RTL survey. It is now isolated in a `<bdi dir="ltr">`.
- **Note:** `RATING_NUMBER` scales mirror with the survey — a 0-10 scale starts from the right in Arabic. The per-question `order: "rtl"` asset composes with this, so it flips the scale relative to the survey direction rather than to the page.
- **Tests:** Added `test/i18n.test.ts` — key coverage per language, tag normalization, param interpolation, the `placeholder` / `getBooleanOptions` facades, and render-level checks (German copy, `pt-BR` normalization, Arabic `dir="rtl"`, and a container going back to `ltr`).

## 🚀 [2.2.4] - 2026-05-15
- **New feature (`Form.send`):** Added an optional fourth parameter `answers: NativeAnswer[]`. When provided, the SDK skips the DOM scrape and the required-question validation loop, pushes the supplied answers directly into `feedback.answers`, and submits via `pushAnswers`. Lets host apps drive a survey from custom UI components without rendering the SDK widgets.
- **Lifecycle hooks preserved:** `beforeSubmitEvent` and `afterSubmitEvent` still fire when answers are passed programmatically, so consumers keep the same submission lifecycle.
- **Backwards compatible:** Existing call sites of `Form.send` are unaffected — the new parameter is optional.

## 🚀 [2.2.2] - 2026-05-07
- **New feature:** Added `sdk.previewPage(selector, input, options?)` and `Form.previewPage(...)` to render a single page from the survey creator without fetching the form from the API and without persisting answers to `/feedback`. The render reuses the production pipeline so behavior (validation, buttons, followups, styling) is identical.
- **New type:** Exported `PreviewPageInput` (`page`, `identity`, `lang`, `product`, `style`, `appId`) for typed preview payloads.
- **Improvement (`form()` constructor):** Accepts optional `profile` and `metadata` parameters to pre-seed the feedback payload at construction time.
- **Fix (`dryRun`):** Followup questions now keep their production behavior under `dryRun`. Previously `Form.callFollowUpQuestion` short-circuited and returned `null` in dry-run, which made followup branches disappear in test/preview flows. POST `/feedback` is still skipped under `dryRun`; only the followup API call was restored.
- **Tests:** Added `test/preview-page.test.ts` covering single-page render, no API fetch, and no `/feedback` POST on submit. Updated `test/dry-run.test.ts` to assert the followup API is called under `dryRun`.
- **Docs:** Added `docs/preview-page-implementation.md` as a self-contained implementation guide for the preview API and the followup fix.

## 🚀 [2.1.12] - 2026-03-20
- **Fix:** Preconditional ALLOW routes now use AND logic — all conditions must be satisfied for a page to be shown. Previously, a single matching condition was enough (OR logic), causing pages to appear when they shouldn't (e.g. Matas survey: page 29 was incorrectly shown for users on "Club Matas appen").
- **Fix:** Each preconditional route now looks up the answer specific to its own `questionRef` instead of reusing a single shared answer across all routes. This prevents incorrect evaluation when multiple preconditions reference different questions.
- **Improvement:** URL query parameters are now captured individually as metadata entries (`query-<key>`), enabling better attribution and segmentation of feedback responses.
- **Improvement:** Removed stray `console.log` statements from `form.ts` and `pageGraphs.ts` that leaked debug output into production builds.
- **Tests:** Added comprehensive test suite for `PageGraph` methods: `getFirstPage`, `getNodeById`, `getNextEdgeByDefault`, `getNextPage` (all operators, DIRECT/LOGICAL/PRECONDITIONAL routes, branching, FINISH transitions, multiplechoice answers, edge cases).
- **Tests:** Added `findDepth` tests and preconditional-aware depth calculation tests (Matas-like surveys).
- **Tests:** Added dedicated `preconditional.test.ts` that reproduces the multi-ALLOW bug and validates the AND-logic fix against the old OR-logic behavior.

## 🚀 [2.1.11] - 2026-03-09
- New feature: Added `dryRun` mode to validate and navigate feedback flows without sending submissions or follow-up requests.
- New feature: Expanded answer processing for `MULTI_QUESTION_MATRIX`, `POINT_SYSTEM`, and multiple choice questions, including stricter validation for required matrix rows.
- Improvement: Added support for custom metadata and improved `INFO_PAGE` rendering with styled titles and conditional content handling.
- Improvement: Refactored renderers and default styles to improve modal consistency, rating placeholders, and mobile responsiveness.
- Fix: Switched time-to-complete tracking from seconds to milliseconds for more accurate analytics.

## 🚀 [2.1.5] - 2026-01-09
- Validation: Required Multi Question Matrix now enforces an answer for every row before allowing submission.
- UX/DX: Clearer error messages when required questions are incomplete, preventing accidental submissions.
- Internal: Hardened matrix answer parsing/serialization used by conditional routing and validation.

## 🚀 [2.1.1] - 2025-10-20
- Added logic to manage conditional in matrix questions: now you can set conditions based on matrix question responses.

## 🚀 [2.1.0] - 2025-10-06
- New feature: Added support for custom CSS classes to the feedback widget, allowing users to apply their own styles.
- Improvement: Enhanced the performance of the feedback widget by optimizing the loading of assets.
- Improvement: Implement domain restriction based on originAllowed and enhance rating hover effects.

## 🚀 [2.0.4] - 2025-09-08
- Preconditional logic:
  - Allow to enter: Allow users to enter a question based on a pre-condition.
  - Skip to question: Allow users to skip to a specific question based on a pre-condition.v.2.0.4

## 🚀 [2.0.3] - 2025-08-25
- Preconditional logic: Added a new preconditional logic feature that allows users to set conditions before displaying a question.
- Improvement: Enhanced the performance of the feedback widget on mobile devices.
- Fix: Resolved an issue that caused the feedback widget to crash on certain browsers.
- Fix: Fixed a bug that caused the progress bar to display incorrectly in some scenarios.

## 🚀 [1.4.9] - 2025-07-14
- New feature: Support for custom themes in the feedback widget.
- Improvement: Performance optimization when loading conditional questions.
- Improvement: Better error handling in integration with external APIs.
- Fix: Resolved an issue that prevented saving responses in matrix widgets under certain conditions.
- Fix: Adjusted progress bar display on mobile devices.
- Fix: Fixed a bug causing duplicate sessions in some browsers.

## 🚀 [1.4.2] - 2025-03-18
- Click and next question: Added a new feature that allows users to click on the question to go to the next question.
- Rating: Option Vertical & Order: Added a new feature that allows users to change the order of the rating options.
- Fixed bugs:
    - Fixed bug in rating placeholders
    - Fixed error on load and get time to completed
    - Fixed multi question bug performance

## 🚀 [1.3.5] - 2024-12-09
- Updated progress count in the progress bar by conditional logic.
- Fixed bugs:
    - Radio extra options widget: Fixed a bug that caused the widget to don't save correctly.

## 🚀 [1.3.4] - 2024-11-25
- Fixed bugs:
    - Increased the deepness of the conditional logic.
    - Fixed a bug.

## 🚀 [1.3.3] - 2024-11-04
- Increase the deepness of the conditional logic.
- Added randomize option to seme widget.
- More personalization options for the extra options widget.
## 🚀 [1.3.2] - 2024-10-22
- Implemented new question types:
    - Multiple matrix: Option to add image to the matrix.
    - Information: A widget that displays information to the user.

## 🚀 [1.3.1] - 2024-10-21
- New conditional logic: Added a new conditional logic feature that allows users to create complex feedback flows based on user responses.
- New conditional types: Added a external redirect and finish conditional logic.
- Fixed bugs:
    - Increased the deepness of the conditional logic.

## 🚀 [1.2.9] - 2024-07-19
- Conditional logic: Added a new conditional logic feature that allows users to create complex feedback flows based on user responses.
- Sessions: Added a new session feature that allows users to save and resume feedback sessions.

## 🚀 [1.2.5] - 2024-05-26
- New widgets: Added a new widget type:
    - Matrix selected: A widget that allows users to select multiple options from a matrix.
    - Priority list: A widget that allows users to rank a list of items by priority.
    - Percentage list values: A widget that allows users to assign percentage values to a list of items.
- Increased the number of options in the multiple choice widget to form 0 or 1 to 2 to 10
- Added a new option to the boolean widget to allow users to select "N/A" as an option.
- Added a new option to the multiple choice widget to allow users to select "Other" as an option.
- Added a new option to the longtext widget to allow users to select "Skip" as an option.
- Init and end page with a new design, include the option to render a custom html.

## 🚀 [1.2.4] - 2024-06-11
### New Features
- Added dynamic conditional options:
  - Finish conditional: A new option that allows users to finish the feedback flow based on a condition.
  - Skip conditional: A new option that allows users to skip a question based on a condition.
  - Redirect conditional: A new option that allows users to redirect to a specific question based on a condition.
- Get default values by params: new possibility to get the default values of the feedback by params.

## 🚀 [1.1.16] - 2024-04-26
- Added image in inputs, now you can add images in the feedback inputs to make it more interactive.
- Added new widget logic to increase the flexibility of the feedback flow
- New widgets: Added a new widget type:
    - Multiple choice image: A widget that allows users to select multiple image options from a list.
    - Contact form: A widget that allows users to submit their contact information.
    - Yes/No: A widget that allows users to answer a yes/no question.
- Fixed bugs:
    - Resolved a bug with stars rating widget on save data 


## 🚀 [1.1.15] - 2024-03-26

### New Features
- Users can now customize the text of various UI elements within the feedback widget:
  - Metadata: Added the ability to pass metadata to the feedback widget. This metadata will be included in the feedback submission.
- New widgets: Added a new widget type:
    - Rating emoji 0-10: A widget that allows users to rate their experience using emojis.
    - Rating emoji 1-5: A widget that allows users to rate their experience using emojis.
    - Rating stars 1-5: A widget that allows users to rate their experience using stars.
    - Rating numbers 0-10: A widget that allows users to rate their experience using numbers.
    - Rating numbers 1-5: A widget that allows users to rate their experience using numbers.

## 🚀 [1.1.13] - 2024-03-08

### New Features
- Users can now customize the text of various UI elements within the feedback widget:
    - Send button
    - Back button
    - Next button
    - Success message
- Additionally, the success screen can be disabled entirely, allowing for more flexibility in the feedback flow.
- Question Format: Introduced a "slim" question format where the label is displayed as a placeholder within the input field.
- Boolean Option Styling: A new special class can be applied to boolean options to position the label on the right side.

### Bug Fixes:
- Resolved several bugs that were identified during initial development. (For detailed information on specific bug fixes, consider adding a link to an issue tracker if applicable)
