'use strict';
// About the app: the licence in plain words, and a way to thank its maker. d: {dialog, licences}
// The same quiet line on every screen of the app: small, in the colour around it. Never a button, a pop-up or a reminder, and never on a TV,
// where the "Made with" line and its QR code lead to the same place.
function coffeeLink() {
  return h('a.coffee', { href: CREDIT.coffee, target: '_blank', rel: 'noopener noreferrer', title: 'Opens PayPal. Only if you like.', onpointerdown: function (e) { e.stopPropagation(); } }, 'Buy me a coffee');
}
function aboutPart(d) {
  function link(url, text, main) { return h('a.btn' + (main ? '.primary' : ''), { href: url, target: '_blank', rel: 'noopener noreferrer' }, text); }
  function open() {
    var area = h('textarea', { rows: 14, readonly: true, hidden: true, 'aria-label': 'Full licence' });
    d.dialog('About Display Board Studio', h('div.about', null,
      h('h3', null, 'Free and open source, for everyone'), h('p', null, 'This is a community project, and there is no paid version. Use it on as many screens as you like, also for your clients. What you make is yours.'),
      h('p', null, 'Everyone may read, change and compile the app. Whoever passes it on, for money or not, must give the source code too and keep the small line that says which app made a board.'),
      h('div.buttons', null, link(PAGE, 'The app’s page'), link('https://github.com/Hojokaiser/DisplayBoardStudio', 'Source code')),
      h('p.soft', null, 'You are responsible for the laws of your own country, such as rules for adverts.'),
      h('button.quiet', { onclick: function () { fetch('licenses.txt').then(function (r) { return r.text(); }).then(function (t) { area.hidden = false; area.value = t; area.scrollTop = 0; area.scrollIntoView({ block: 'nearest' }); }); } }, 'Read the full licence'), area,
      h('p.cline', null, 'Made with care by Hojokaiser. ', coffeeLink())));
  }
  return { open: open };
}
