import {QuestionRenderer} from "./types";
import {placeholder} from "../services/placeholder";
import {t} from "../services/i18n";

/** Unit and total of a POINT_SYSTEM question (DD-1107): "%" and 100 unless the question says otherwise. */
export function pointSystemConfig(assets: any): {unit: string; total: number; isPercent: boolean} {
    const rawUnit = typeof assets?.pointUnit === "string" ? assets.pointUnit.trim() : "";
    const rawTotal = Number(assets?.pointTotal);
    const unit = rawUnit || "%";
    const total = Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : 100;
    return {unit, total, isPercent: unit === "%"};
}

/** Sums without float noise (0.1 + 0.2). */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

export const renderPointSystem: QuestionRenderer = ({
    question,
    language
}) => {
    const {ref, value} = question;
    const {unit, total: totalPoints, isPercent} = pointSystemConfig((question as any).assets);

    const element = document.createElement("div");
    const elementTypeClass = "magicfeedback-point-system";

    const pointSystemContainer = document.createElement("div");
    pointSystemContainer.classList.add("magicfeedback-point-system-container");

    const pointSystemList = document.createElement("ul");
    pointSystemList.classList.add("magicfeedback-point-system-list");
    pointSystemList.style.padding = "0";


    const errorMessage = document.createElement("div");
    errorMessage.classList.add("magicfeedback-error");
    errorMessage.textContent = isPercent && totalPoints === 100
        ? placeholder.pointsystemerror(language || 'en')
        : t(language, "pointSystem.errorTotal", {total: totalPoints, unit});
    errorMessage.style.color = "var(--mf-danger-text, #C70039)";
    errorMessage.style.fontSize = "14px";
    errorMessage.style.textAlign = "end";
    errorMessage.style.width = "100%";
    errorMessage.style.display = "none";

    const totalPointsContainer = document.createElement("div");
    totalPointsContainer.classList.add("magicfeedback-point-system-total");
    totalPointsContainer.style.textAlign = "end";
    totalPointsContainer.style.fontSize = "15px";
    totalPointsContainer.style.marginTop = "5px";

    // "0 / 100 %" is all digits and neutrals, so in an RTL survey the bidi
    // algorithm would reorder it to "% 100 / 0". <bdi> isolates the run and
    // resolves it LTR, while the box keeps following the survey direction.
    const totalPointsValue = document.createElement("bdi");
    totalPointsValue.setAttribute("dir", "ltr");
    totalPointsValue.textContent = `0 / ${totalPoints} ${unit}`;
    totalPointsContainer.appendChild(totalPointsValue);

    // Custom units also say what is left to hand out ("8 Hours left"). Its own
    // line under the total: the total box is a flex row in the stylesheets.
    const leftValue = document.createElement("div");
    leftValue.classList.add("magicfeedback-point-system-left");
    leftValue.setAttribute("dir", "ltr");
    leftValue.style.textAlign = "end";
    leftValue.style.fontSize = "14px";
    leftValue.style.marginTop = "2px";
    leftValue.style.color = "var(--mf-text-secondary, #555)";
    leftValue.style.display = isPercent ? "none" : "block";
    leftValue.textContent = t(language, "pointSystem.left", {left: totalPoints, unit});

    const sumOthers = (except?: HTMLInputElement) => {
        let sum = 0;
        pointSystemList.querySelectorAll("input").forEach((input) => {
            if (input !== except) sum += Number((input as HTMLInputElement).value) || 0;
        });
        return round(sum);
    };

    value.forEach((option, index) => {
        const item = document.createElement("li");
        item.classList.add("magicfeedback-point-system-item");
        item.style.display = "flex";
        item.style.justifyContent = "space-between";
        item.style.alignItems = "center";
        item.style.margin = "5px";

        const itemLabel = document.createElement("label");
        itemLabel.textContent = option;
        itemLabel.style.fontSize = "15px";
        itemLabel.style.textAlign = "start";
        item.appendChild(itemLabel);

        const inputContainer = document.createElement("span");
        inputContainer.classList.add("magicfeedback-point-system-input-container");

        const itemInput = document.createElement("input");
        itemInput.name = ref;
        itemInput.id = `${option}`;
        itemInput.type = "number";
        itemInput.min = "0";
        itemInput.max = `${totalPoints}`;
        if (!isPercent || !Number.isInteger(totalPoints)) itemInput.step = "any";
        itemInput.dataset.pointUnit = unit;
        itemInput.value = `0`;
        itemInput.classList.add("magicfeedback-input");
        itemInput.style.width = `${Math.max(40, 18 + String(totalPoints).length * 10)}px`;
        itemInput.style.border = "0";
        itemInput.style.textAlign = "center";
        itemInput.style.margin = "0 5px";
        itemInput.autofocus = index === 0;

        // Body size of its own: it inherited a heading-like size, so "Hours" was huge.
        const percentSymbol = document.createElement("span");
        percentSymbol.classList.add("magicfeedback-point-system-unit");
        percentSymbol.textContent = unit;
        percentSymbol.style.fontSize = "15px";
        percentSymbol.style.fontWeight = "400";
        percentSymbol.style.whiteSpace = "nowrap";
        percentSymbol.style.color = "var(--mf-text-secondary, #555)";

        itemInput.addEventListener("input", () => {
            // Going over the total clamps this field to what is left (never
            // resets it): the others keep their values.
            const others = sumOthers(itemInput);
            let own = Number(itemInput.value) || 0;
            if (own < 0) own = 0;
            if (round(others + own) > totalPoints) {
                own = Math.max(0, round(totalPoints - others));
                itemInput.value = `${own}`;
            }
            const total = round(others + own);
            const left = round(totalPoints - total);

            const submitButton = document.getElementById("magicfeedback-submit");
            if (submitButton) {
                if (left > 0) {
                    submitButton.setAttribute("disabled", "true");
                } else {
                    submitButton.removeAttribute("disabled");
                }
            }
            if (left > 0) {
                totalPointsContainer.style.color = "orange";
            } else {
                errorMessage.style.display = "none";
                totalPointsContainer.style.color = "green";
            }

            totalPointsValue.textContent = `${total} / ${totalPoints} ${unit}`;
            leftValue.textContent = t(language, "pointSystem.left", {left, unit});
        });

        itemInput.addEventListener("focus", () => {
            const submitButton = document.getElementById("magicfeedback-submit");
            if (submitButton) {
                submitButton.setAttribute("disabled", "true");
                submitButton.addEventListener("pointerover", () => {
                    if (sumOthers() < totalPoints) errorMessage.style.display = "block";
                })
            }
        });

        inputContainer.appendChild(itemInput);
        inputContainer.appendChild(percentSymbol);

        item.appendChild(inputContainer);
        pointSystemList.appendChild(item);
    });

    pointSystemContainer.appendChild(pointSystemList);
    pointSystemContainer.appendChild(totalPointsContainer);
    pointSystemContainer.appendChild(leftValue);
    pointSystemContainer.appendChild(errorMessage);
    element.appendChild(pointSystemContainer);

    return {element, elementTypeClass};
};
