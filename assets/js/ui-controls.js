(function () {
  let statusTimer, toastTimer;
  function toast(message) {
    const element = document.getElementById("toast");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove("show"), 2800);
  }
  function status(message) {
    const element = document.getElementById("status");
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => element.classList.remove("show"), 4500);
  }
  function togglePanel(id) {
    const panel = document.getElementById(id);
    document.querySelectorAll(".side").forEach(other => {
      if (other !== panel) other.classList.remove("open");
    });
    panel.classList.toggle("open");
  }
  function closePanel(id) {
    document.getElementById(id)?.classList.remove("open");
  }
  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ym_theme", theme);
  }
  function initTheme() {
    setTheme(localStorage.getItem("ym_theme") || "dark");
  }
  window.YMUI = { toast, status, togglePanel, closePanel, setTheme, initTheme };
})();
