(function () {
  var choice = "system";
  try {
    var saved = localStorage.getItem("denetron-theme");
    if (saved === "light" || saved === "dark") choice = saved;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  var dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
})();
