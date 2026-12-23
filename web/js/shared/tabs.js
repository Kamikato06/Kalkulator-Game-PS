/**
 * Makes a `role="tablist"` work with clicks and arrow keys. Calls `onSelect` with the chosen tab, and
 * returns a function that chooses a tab.
 */
export function initTabs(list, onSelect) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];

  function select(chosen) {
    for (const tab of tabs) {
      tab.setAttribute("aria-selected", tab === chosen);
      tab.tabIndex = tab === chosen ? 0 : -1;
    }
    onSelect(chosen);
  }

  list.addEventListener("click", (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener("keydown", (event) => {
    const current = tabs.indexOf(event.target);
    const next = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];
    if (next === undefined) return;

    event.preventDefault();
    select(tabs[next]);
    tabs[next].focus();
  });
  return select;
}
