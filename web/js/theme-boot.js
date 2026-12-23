// Sets the theme before the page shows, so it doesn't flash in the wrong one. That's why this is a
// classic script in the <head>, unlike `shared/theme.js`, which saves the visitor's choice.

{
  let choice = null;
  try {
    choice = JSON.parse(localStorage.getItem("kazugames_theme_v1"));
  } catch {} // Without storage, the theme follows the device.

  const deviceTheme = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.dataset.theme = choice ?? deviceTheme;
}
