(function () {
  try {
    var preference = localStorage.getItem("jv-theme") || "dark";
    var system =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark";
    document.documentElement.dataset.theme = preference === "system" ? system : preference;
  } catch {
    document.documentElement.dataset.theme = "dark";
  }
})();
