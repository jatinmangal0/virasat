// Runs in the <head>, before anything is drawn, so a page never flashes the wrong theme.
// Dark or light is the visitor's own choice (saved by night.js); on a first visit it follows the device.
(function () {
  // A refresh of a city or its Explore page goes straight back to it (app.js): hide the street until then,
  // so it never flashes up first. A safety timer shows it anyway if something goes wrong.
  try {
    var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0], kind = nav && nav.type;
    var path = location.pathname.replace(/\/+$/, '');
    if (path && (/\/explore$/.test(path) || kind === 'reload' || kind === 'back_forward')) {
      document.documentElement.classList.add('deep-open');
      setTimeout(function () { document.documentElement.classList.remove('deep-open'); }, 6000);
    }
  } catch (e) {}
})();
(function () {
  var saved = null, dark = false;
  try { saved = localStorage.getItem('virasat-night'); } catch (e) {}
  if (saved === '1') dark = true;
  else if (saved === null) { try { dark = matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) {} }
  if (!dark) return;
  var html = document.documentElement;
  html.classList.add('dark');
  // the rest of the site's dark styles hang on body.is-night: set it the moment <body> exists
  var mark = function () { if (!document.body) return false; document.body.classList.add('is-night'); return true; };
  if (!mark()) { var mo = new MutationObserver(function () { if (mark()) mo.disconnect(); }); mo.observe(html, { childList: true }); }
})();
