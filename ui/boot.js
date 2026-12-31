'use strict';
// First on every page, and never updated on its own. If a new part keeps the page from starting, the page is
// loaded once more, and then the program goes back to the version before.
var boot = (function () {
  var done = false;
  fetch('api/trial').then(function (r) { return r.text(); }).then(function (t) { if (t === '1') setTimeout(function () { if (!done) location.reload(); }, 8000); });
  return { works: function () { done = true; fetch('api/works', { method: 'POST', body: '' }); } };
})();
