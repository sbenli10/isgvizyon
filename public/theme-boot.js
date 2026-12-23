(function () {
  try {
    localStorage.setItem("denetron-theme", "dark");
    document.documentElement.classList.remove("light");
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";
  } catch (error) {
    document.documentElement.classList.add("dark");
  }
})();
