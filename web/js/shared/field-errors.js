import { element } from "./dom.js";

/**
 * Checks fields when the visitor leaves them, and explains below each field what to fix. The
 * explanation goes away as soon as the field is right.
 *
 * `rules` has pairs of an input and a function that returns what's wrong with it, or "". Returns a
 * function that checks every field, and focuses the first one that is wrong.
 */
export function checkFields(rules) {
  const checks = rules.map(([input, findProblem]) => {
    const explanation = createExplanation(input);
    const isRight = () => {
      const problem = findProblem(input);
      if (explanation.textContent !== problem) explanation.textContent = problem;
      input.setAttribute("aria-invalid", problem !== "");
      return problem === "";
    };
    input.addEventListener("change", isRight);
    input.addEventListener("input", () => {
      if (explanation.textContent) isRight();
    });
    return { input, isRight };
  });

  return () => {
    const wrong = checks.filter(({ isRight }) => !isRight());
    wrong[0]?.input.focus();
    return wrong.length === 0;
  };
}

function createExplanation(input) {
  const explanation = element("p", "field-error");
  explanation.id = `${input.id}Error`;
  explanation.setAttribute("role", "alert");
  input.setAttribute("aria-describedby", explanation.id);
  input.closest(".field").append(explanation);
  return explanation;
}
