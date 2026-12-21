(function () {
  const KEY = "ym_session";
  window.YMAuth = {
    login(username, password) {
      if (!username || !password) return false;
      sessionStorage.setItem(KEY, JSON.stringify({ username, at: Date.now() }));
      return true;
    },
    current() {
      try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (_) { return null; }
    },
    logout() {
      sessionStorage.removeItem(KEY);
    }
  };
})();
