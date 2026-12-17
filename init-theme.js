/* Pre-paint theme, status-bar & language bootstrap (externalized for strict CSP — zero inline scripts!) */
(function () {
  try {
    var VALID_SCHEMES = { dark: true, light: true, 'light dark': true };
    var rawScheme = localStorage.getItem('open_climb_theme_v10');
    var savedScheme = rawScheme && VALID_SCHEMES[rawScheme] ? rawScheme : 'dark';
    var schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (schemeMeta) schemeMeta.content = savedScheme;
    var isDark =
      savedScheme === 'dark' ||
      (savedScheme === 'light dark' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = isDark ? '#13161B' : '#F4F6FA';
    var appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (appleMeta) appleMeta.content = isDark ? 'black-translucent' : 'default';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    var savedSurf = localStorage.getItem('open_climb_surface_v1');
    if (savedSurf === 'solid') {
      document.documentElement.dataset.uiSurface = 'solid';
    } else {
      delete document.documentElement.dataset.uiSurface;
    }

    var qpLang = new URLSearchParams(window.location.search).get('lang');
    var savedLang = qpLang === 'en' || qpLang === 'ja' ? qpLang : localStorage.getItem('open_climb_lang_v12');
    var initLang = savedLang === 'en' || savedLang === 'ja' ? savedLang : 'ja';
    document.documentElement.lang = initLang;
    if (initLang === 'en') document.title = 'B-River 3D — Hita Bouldering Map';
  } catch (_) {}
})();
