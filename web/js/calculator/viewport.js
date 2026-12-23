/** Whether the catalog and the calculator are separate slides, as `calculator.css` lays them out. */
const mobile = matchMedia("(max-width: 980px)");

export const isMobile = () => mobile.matches;
