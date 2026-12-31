'use strict';
// Ready-made boards: pick one, then change the words and prices. d: {dialog, toast, element, sample, uid, brand, start, blank}
// Everything here is made of normal cards, so a screen needs nothing new to show it. The drawings are our own.
var TEMPLATES = (function () {
  // ---- Drawings, 400 x 400
  var A = {
    coffee: '<path d="M285 170h28a42 42 0 010 84h-34" fill="none" stroke="#8a5a3a" stroke-width="22"/><path d="M80 140h214v96a92 92 0 01-92 92h-30a92 92 0 01-92-92z" fill="#fffaf0" stroke="#8a5a3a" stroke-width="7"/><ellipse cx="187" cy="142" rx="107" ry="24" fill="#f3ead9"/><ellipse cx="187" cy="144" rx="90" ry="17" fill="#6b3f22"/><path d="M187 156c-20-10-34-15-24-22 9-5 20-1 24 4 4-5 15-9 24-4 10 7-4 12-24 22z" fill="#e9c9a0"/><ellipse cx="187" cy="346" rx="146" ry="20" fill="#d3b88f"/><g fill="none" stroke="#d3b88f" stroke-width="12" stroke-linecap="round"><path d="M140 96c-16-20 16-34 0-56M187 90c-16-22 16-38 0-62M234 96c-16-20 16-34 0-56"/></g>',
    burger: '<path d="M60 176c0-74 62-116 140-116s140 42 140 116z" fill="#e79a3c"/><g fill="#fff0cf"><ellipse cx="140" cy="112" rx="11" ry="7"/><ellipse cx="196" cy="90" rx="11" ry="7"/><ellipse cx="252" cy="112" rx="11" ry="7"/><ellipse cx="172" cy="136" rx="11" ry="7"/><ellipse cx="228" cy="138" rx="11" ry="7"/></g><path d="M48 190q19-20 38 0t38 0 38 0 38 0 38 0 38 0 38 0 38 0v22H48z" fill="#6cc04a"/><rect x="58" y="206" width="284" height="24" rx="12" fill="#e5483a"/><path d="M64 228h272l-54 34-34-30-52 34-40-34z" fill="#ffd24a"/><rect x="54" y="240" width="292" height="46" rx="23" fill="#6e3b20"/><path d="M62 296h276v14a40 40 0 01-40 40H102a40 40 0 01-40-40z" fill="#e79a3c"/>',
    pizza: '<circle cx="200" cy="200" r="164" fill="#d98a35"/><circle cx="200" cy="200" r="140" fill="#ffd05c"/><g fill="#d63c2c"><circle cx="140" cy="136" r="26"/><circle cx="246" cy="118" r="26"/><circle cx="290" cy="206" r="26"/><circle cx="206" cy="212" r="26"/><circle cx="118" cy="232" r="26"/><circle cx="178" cy="300" r="26"/><circle cx="262" cy="288" r="26"/></g><g fill="#4f9a3a"><ellipse cx="190" cy="152" rx="17" ry="8" transform="rotate(-30 190 152)"/><ellipse cx="240" cy="170" rx="17" ry="8" transform="rotate(40 240 170)"/><ellipse cx="160" cy="262" rx="17" ry="8" transform="rotate(20 160 262)"/><ellipse cx="222" cy="262" rx="17" ry="8" transform="rotate(-50 222 262)"/></g><path d="M200 200V60M200 200l122 70M200 200L78 270" stroke="#d98a35" stroke-width="6"/>',
    bread: '<path d="M58 180c0-62 62-92 142-92s142 30 142 92c0 26-14 40-26 46v72a28 28 0 01-28 28H112a28 28 0 01-28-28v-72c-12-6-26-20-26-46z" fill="#c9772d"/><path d="M82 180c0-46 54-68 118-68s118 22 118 68c0 18-12 28-26 32v72a18 18 0 01-18 18H126a18 18 0 01-18-18v-72c-14-4-26-14-26-32z" fill="#ffdf9f"/><g stroke="#e8b765" stroke-width="12" stroke-linecap="round"><path d="M150 160l28 36M200 152l28 36M156 232l28 36M212 226l28 36"/></g>',
    drink: '<path d="M262 40l-40 100" stroke="#ff6f91" stroke-width="14" stroke-linecap="round"/><path d="M92 110h216L200 246z" fill="#dff3ff" opacity=".55"/><path d="M116 140h168L200 246z" fill="#ff9d3b"/><path d="M200 240v104" stroke="#dff3ff" stroke-width="14"/><rect x="134" y="338" width="132" height="16" rx="8" fill="#dff3ff"/><circle cx="296" cy="112" r="42" fill="#ffc83d"/><circle cx="296" cy="112" r="30" fill="#fff0b8"/><path d="M296 82v60M266 112h60M275 91l42 42M317 91l-42 42" stroke="#ffc83d" stroke-width="5"/><circle cx="180" cy="168" r="8" fill="#fff" opacity=".7"/><circle cx="212" cy="190" r="6" fill="#fff" opacity=".7"/>',
    ice: '<path d="M128 214h144l-72 156z" fill="#e3a04b"/><path d="M150 214l70 112M200 214l36 76M250 214l-70 112M200 214l-36 76" stroke="#c07c2c" stroke-width="6"/><circle cx="146" cy="170" r="58" fill="#ff9ebb"/><circle cx="254" cy="170" r="58" fill="#a5e3c6"/><circle cx="200" cy="104" r="62" fill="#fff3d8"/><rect x="112" y="198" width="176" height="28" rx="14" fill="#f2b866"/><circle cx="214" cy="38" r="20" fill="#e0344a"/><path d="M216 22c4-14 14-18 26-18" fill="none" stroke="#4f9a3a" stroke-width="6" stroke-linecap="round"/>',
    plate: '<circle cx="200" cy="200" r="128" fill="#fffaf0" stroke="#cbbfa8" stroke-width="5"/><circle cx="200" cy="200" r="92" fill="#ece2cf"/><path d="M150 214c0-36 26-60 58-56s50 26 44 54-32 42-60 40-42-16-42-38z" fill="#b5552b"/><path d="M168 200l44-24M176 222l56-30M196 236l42-24" stroke="#7c3316" stroke-width="7" stroke-linecap="round"/><circle cx="238" cy="246" r="13" fill="#e5483a"/><path d="M152 236c-4 18 8 28 22 30-2-16-8-26-22-30z" fill="#6cc04a"/><path d="M34 90v52c0 20 24 20 24 0V90M46 90v220" fill="none" stroke="#d7dde6" stroke-width="10" stroke-linecap="round"/><path d="M358 310V90c-26 14-30 74-22 118h20" fill="#d7dde6" stroke="#d7dde6" stroke-width="10" stroke-linejoin="round"/>',
    bag: '<path d="M140 146v-30a60 60 0 01120 0v30" fill="none" stroke="#f3ead9" stroke-width="16"/><path d="M84 136h232l20 214H64z" fill="#ff6b57"/><path d="M84 136h232l4 40H80z" fill="#e0523f"/><circle cx="162" cy="220" r="20" fill="#fff"/><circle cx="238" cy="292" r="20" fill="#fff"/><path d="M244 206l-88 100" stroke="#fff" stroke-width="16" stroke-linecap="round"/>',
    scissors: '<path d="M126 60l116 190M274 60L158 250" stroke="#8f9db2" stroke-width="26" stroke-linecap="round"/><circle cx="200" cy="184" r="11" fill="#3b4557"/><circle cx="134" cy="292" r="44" fill="none" stroke="#ff7fa8" stroke-width="22"/><circle cx="266" cy="292" r="44" fill="none" stroke="#ff7fa8" stroke-width="22"/>',
    gym: '<rect x="80" y="186" width="240" height="28" rx="8" fill="#cfd7e2"/><rect x="84" y="110" width="48" height="180" rx="16" fill="#ff7a45"/><rect x="268" y="110" width="48" height="180" rx="16" fill="#ff7a45"/><rect x="44" y="142" width="34" height="116" rx="13" fill="#ffb08c"/><rect x="322" y="142" width="34" height="116" rx="13" fill="#ffb08c"/><rect x="20" y="184" width="26" height="32" rx="8" fill="#cfd7e2"/><rect x="354" y="184" width="26" height="32" rx="8" fill="#cfd7e2"/>',
    heart: '<path d="M200 344C96 268 50 210 50 148c0-46 34-80 78-80 32 0 58 18 72 46 14-28 40-46 72-46 44 0 78 34 78 80 0 62-46 120-150 196z" fill="#f0566a"/><path d="M62 196h76l24-52 38 104 28-74 14 22h96" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>',
    house: '<path d="M84 186h232v160H84z" fill="#fff3dc"/><path d="M46 200L200 66l154 134" fill="none" stroke="#e5583f" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><rect x="172" y="246" width="60" height="100" rx="6" fill="#3f7dc9"/><circle cx="220" cy="298" r="5" fill="#fff"/><rect x="108" y="224" width="44" height="44" rx="5" fill="#9fd3ff"/><rect x="252" y="224" width="44" height="44" rx="5" fill="#9fd3ff"/><path d="M40 346h320" stroke="#5fae4c" stroke-width="16" stroke-linecap="round"/>',
    flower: '<path d="M200 200v156M200 300c-50 0-66-28-70-52 40-2 64 16 70 52zM200 326c50 0 66-28 70-52-40-2-64 16-70 52z" fill="#5fae4c" stroke="#5fae4c" stroke-width="10" stroke-linejoin="round"/><g fill="#ff86b0"><circle cx="200" cy="82" r="42"/><circle cx="258" cy="124" r="42"/><circle cx="236" cy="192" r="42"/><circle cx="164" cy="192" r="42"/><circle cx="142" cy="124" r="42"/></g><circle cx="200" cy="142" r="34" fill="#ffd24a"/>',
    key: '<circle cx="200" cy="200" r="198" fill="#22304a"/><g transform="translate(60 60) scale(.7)"><circle cx="136" cy="200" r="72" fill="none" stroke="#ffc83d" stroke-width="36"/><path d="M206 200h152M300 200v52M346 200v40" stroke="#ffc83d" stroke-width="32" stroke-linecap="round"/><path d="M92 160a60 60 0 0140-20" fill="none" stroke="#fff0b8" stroke-width="10" stroke-linecap="round"/></g>',
    party: '<circle cx="200" cy="200" r="198" fill="#22304a"/><g transform="translate(60 60) scale(.7)"><path d="M66 346l70-190 120 120z" fill="#ffc83d"/><path d="M94 270l48 48M116 210l84 84" stroke="#f0566a" stroke-width="16"/><g fill="none" stroke-width="12" stroke-linecap="round"><path d="M196 150c10-40-14-54 6-92" stroke="#74bdff"/><path d="M244 180c30-30 50 2 92-34" stroke="#8fd16a"/><path d="M226 126l40-58" stroke="#ff86b0"/></g><circle cx="318" cy="92" r="14" fill="#f0566a"/><circle cx="146" cy="84" r="12" fill="#8fd16a"/><circle cx="334" cy="224" r="13" fill="#74bdff"/><rect x="276" y="112" width="20" height="20" rx="4" fill="#ffc83d" transform="rotate(20 286 122)"/></g>',
    hands: '<circle cx="200" cy="200" r="198" fill="#22304a"/><g transform="translate(60 60) scale(.7)"><circle cx="122" cy="128" r="42" fill="#ffc83d"/><circle cx="278" cy="128" r="42" fill="#74bdff"/><circle cx="200" cy="104" r="50" fill="#ff8f6b"/><path d="M46 318c0-78 30-124 76-124 22 0 40 10 52 28-16 24-24 56-24 96z" fill="#ffc83d"/><path d="M354 318c0-78-30-124-76-124-22 0-40 10-52 28 16 24 24 56 24 96z" fill="#74bdff"/><path d="M110 334c0-96 36-154 90-154s90 58 90 154z" fill="#ff8f6b"/></g>',
    book: '<path d="M200 116c-40-28-96-34-152-26v206c56-8 112-2 152 26 40-28 96-34 152-26V90c-56-8-112-2-152 26z" fill="#fffaf0"/><path d="M200 116v206" stroke="#d9cdb6" stroke-width="10"/><g stroke="#74bdff" stroke-width="11" stroke-linecap="round"><path d="M82 142c30-2 58 2 84 14M82 184c30-2 58 2 84 14M82 226c30-2 58 2 84 14"/></g><g stroke="#ff8f6b" stroke-width="11" stroke-linecap="round"><path d="M318 142c-30-2-58 2-84 14M318 184c-30-2-58 2-84 14M318 226c-30-2-58 2-84 14"/></g>',
    cup: '<circle cx="200" cy="200" r="198" fill="#22304a"/><g transform="translate(60 60) scale(.7)"><path d="M120 66h160v96a80 80 0 01-160 0z" fill="#ffc83d"/><path d="M120 92H66c0 58 24 88 62 92M280 92h54c0 58-24 88-62 92" fill="none" stroke="#ffc83d" stroke-width="18"/><path d="M200 240v56" stroke="#e0a21f" stroke-width="26"/><path d="M140 296h120v44H140z" fill="#e0a21f"/><path d="M200 98l14 30 32 4-24 22 7 32-29-16-29 16 7-32-24-22 32-4z" fill="#fff6d6"/></g>',
    helmet: '<circle cx="200" cy="200" r="198" fill="#22304a"/><g transform="translate(60 60) scale(.7)"><path d="M72 252c0-88 56-148 128-148s128 60 128 148z" fill="#ffc83d"/><path d="M172 106h56v92h-56z" fill="#ffe08a"/><rect x="44" y="248" width="312" height="34" rx="17" fill="#e0a21f"/><path d="M118 160v56M282 160v56" stroke="#e0a21f" stroke-width="12" stroke-linecap="round"/></g>'
  };
  // ---- Cards
  function rows(t, keys) {
    return t.split(';').map(function (l) {
      l = l.trim(); if (l[0] === '#') return { name: l.slice(1), head: true };
      var r = {}; l.split('|').forEach(function (v, i) { if (v || keys[i] === 'desc') r[keys[i]] = v; }); return r;
    });
  }
  function menu(title, t, when) { return { type: 'menu', name: title, title: title, rows: rows(t, ['name', 'price', 'desc']), secs: 14, when: when }; }
  function numbers(title, t) { return { type: 'numbers', name: title, title: title, rows: rows(t, ['name', 'value', 'unit', 'warn', 'bad']), secs: 12 }; }
  function work(title, t) { return { type: 'workload', name: title, title: title, rows: rows(t, ['name', 'value', 'max']), secs: 12 }; }
  function page(name, els, more) { return Object.assign({ type: 'page', name: name, secs: 10, els: els }, more || {}); }
  // A big promise on the left, a drawing on the coloured side.
  function hero(name, big, small, art) {
    return page(name, [['box', 56, 0, 44, 100, { back: 'accent', enter: 'right' }], ['media', 60, 18, 36, 64, { art: art, enter: 'pop', wait: .4 }],
      ['text', 6, 20, 45, 40, { text: big, enter: 'fade', wait: .2 }], ['text', 6, 65, 45, 15, { text: small, bold: false, color: 'soft', enter: 'fade', wait: .6 }]]);
  }
  // An offer: the price is what people should remember.
  function offer(name, big, small, price, art, when) {
    return page(name, [['box', 0, 0, 50, 100, { back: 'accent', enter: 'left' }], ['text', 5, 12, 40, 32, { text: big, color: 'bg', enter: 'fade', wait: .4 }], ['text', 5, 48, 40, 13, { text: small, color: 'bg', bold: false, enter: 'fade', wait: .7 }],
      ['text', 5, 67, 40, 21, { text: price, color: 'bg', loop: 'pulse' }], ['media', 55, 14, 40, 72, { art: art, enter: 'pop', wait: .3 }]], { when: when });
  }
  // Three things side by side.
  function three(name, title, list) {
    var els = [['text', 5, 6, 90, 13, { text: title, align: 'center' }]];
    list.forEach(function (l, i) {
      var x = 5 + i * 31;
      els.push(['box', x, 24, 28, 68, { back: 'card', round: true, enter: 'up', wait: i * .25 }], ['media', x + 4, 28, 20, 34, { art: l[0], enter: 'pop', wait: .3 + i * .25 }],
        ['text', x + 2, 65, 24, 10, { text: l[1], align: 'center' }], ['text', x + 2, 77, 24, 11, { text: l[2], align: 'center', color: 'accent' }]);
    });
    return page(name, els);
  }
  function welcome(name, big, small, news) {
    return page(name, [['clock', 73, 7, 22, 9, { show: 'time', align: 'right' }], ['text', 6, 20, 78, 30, { text: big, enter: 'up' }], ['text', 6, 54, 78, 13, { text: small, bold: false, color: 'soft', enter: 'fade', wait: .5 }],
      ['ticker', 0, 75, 100, 10, { text: news }]]);
  }
  function scan(big, small) {
    return page('Scan me', [['text', 6, 18, 44, 38, { text: big }], ['text', 6, 62, 44, 14, { text: small, bold: false, color: 'soft' }], ['qr', 54, 14, 40.5, 72, { enter: 'pop' }]]);
  }
  function until(name, big, time, small, after) {
    return page(name, [['text', 8, 10, 84, 20, { text: big, align: 'center' }], ['countdown', 15, 34, 70, 34, { time: time, after: after, align: 'center', loop: 'pulse' }], ['text', 15, 76, 70, 12, { text: small, align: 'center', bold: false, color: 'soft' }]]);
  }
  // Short points, one below the other.
  function points(name, title, list, art) {
    var els = [['text', 6, 8, 58, 15, { text: title }], ['box', 6, 31, 1, 57, { back: 'accent', enter: 'fade' }], ['text', 10, 30, 52, 60, { text: list.join('\n\n'), bold: false, enter: 'left', wait: .2 }]];
    els.push(['media', 67, 24, 28, 50, { art: art, enter: 'pop', wait: .4 }]); return page(name, els, { secs: 14 });
  }
  var MORNING = { part: 'morning', from: '06:00', to: '11:00', days: [] }, NOON = { part: 'noon', from: '11:00', to: '16:00', days: [] }, EVENING = { part: 'evening', from: '16:00', to: '22:00', days: [] };
  function own(bg, accent) { return { bg: bg, accent: accent }; }
  var F = 'Food and drink', B = 'Shops and services', O = 'Office and school', N = 'Numbers and IT';
  return { art: A, groups: [F, B, O, N], list: [
    ['Café', F, 'paper', 'Coffee, cake and a quick offer', function () { return [
      menu('Coffee and cake', '#Hot drinks;Flat white|32.00;Cappuccino|34.00;Americano|28.00;Hot chocolate|38.00;#Something sweet;Carrot cake|45.00;Croissant|30.00;Banana bread|35.00'),
      offer('Coffee and cake offer', 'Coffee and cake', 'Any coffee with a slice of cake', '65.00', 'coffee'), hero('Fresh beans', 'Freshly roasted beans', 'Take a bag home today', 'coffee'), scan('See our menu on your phone', 'Point your camera at the code')]; }],
    ['Restaurant, all day', F, 'slate', 'Changes from breakfast to lunch to dinner', function () { return [
      menu('Breakfast', '#From the kitchen;Full breakfast|95.00|Eggs, bacon, toast;Omelette|75.00|Three fillings;Pancakes|68.00|Berries and cream;#Drinks;Coffee|28.00;Fresh juice|35.00', MORNING),
      menu('Lunch', '#Lunch;Beef burger|95.00|Chips and salad;Chicken wrap|82.00|Lemon and herb;Garden pasta|85.00|Tomato and basil;#Drinks;Iced tea|32.00;Lemonade|30.00', NOON),
      menu('Dinner', '#Starters;Soup of the day|55.00;Garlic bread|42.00;#Mains;Sirloin steak|185.00|Pepper sauce;Grilled fish|160.00|Rice and greens;Mushroom risotto|125.00', EVENING),
      hero('Chef’s special', 'Chef’s special today', 'Ask your waiter what is cooking', 'plate'), welcome('Welcome', 'Welcome, take a seat', 'Kitchen open until 22:00', 'Book your table for the weekend\nWe cater for parties')]; }],
    ['Burger takeaway', F, 'chili', 'Big pictures, combos and prices', function () { return [
      menu('Burgers', '#Burgers;Classic|75.00;Cheese|85.00;Double beef|110.00;Crispy chicken|88.00;Veggie|80.00;#Sides;Chips|30.00;Onion rings|35.00;Cold drink|22.00'),
      offer('Combo', 'Burger combo', 'Burger, chips and a cold drink', '119.00', 'burger'), three('Favourites', 'Our favourites', [['burger', 'Double beef', '110.00'], ['drink', 'Milkshake', '45.00'], ['ice', 'Ice cream', '30.00']]), scan('Order ahead', 'Scan, order and skip the queue')]; }],
    ['Pizza place', F, own('#1d2a22', '#ff7a45'), 'Pizza menu and a two-for-one night', function () { return [
      menu('Pizza', '#Pizza;Margherita|89.00|Tomato, mozzarella, basil;Pepperoni|109.00|Double pepperoni;Four cheese|115.00|Creamy and rich;Garden|99.00|Peppers, olives, onion;#Extras;Garlic bread|42.00;Side salad|48.00'),
      offer('Two for one', 'Two for one', 'Every Tuesday from 17:00', '109.00', 'pizza'), until('Lunch deal', 'Lunch deal ends in', '15:00', 'Any small pizza and a drink', 'See you tomorrow'), hero('Delivery', 'We deliver to you', 'Call us or order at the counter', 'pizza')]; }],
    ['Bakery', F, own('#fff4e3', '#a5481a'), 'Bread, sweet things and today’s bake', function () { return [
      menu('Baked today', '#Bread;White loaf|22.00;Sourdough|48.00;Rye|45.00;Rolls, six|24.00;#Sweet;Apple pie|38.00;Cinnamon bun|28.00;Chocolate muffin|25.00'),
      hero('Fresh bread', 'Warm from the oven', 'Fresh bread at 07:00 and 11:00', 'bread'), offer('End of day', 'Half price', 'All bread after 17:00', '50% off', 'bread'), welcome('Orders', 'Order a birthday cake', 'Please give us two days', 'Open Monday to Saturday\nFresh sandwiches from 10:00')]; }],
    ['Bar and happy hour', F, own('#1a1230', '#ff9d3b'), 'Drinks, a countdown and live events', function () { return [
      menu('Drinks', '#Cocktails;Mojito|85.00;Margarita|90.00;Gin and tonic|70.00;#Beer and wine;Draught beer|45.00;House red|55.00;House white|55.00;#No alcohol;Virgin mojito|55.00;Iced tea|35.00'),
      until('Happy hour', 'Happy hour ends in', '19:00', 'Two cocktails for the price of one', 'Back tomorrow at 17:00'), offer('Cocktail', 'Cocktail of the week', 'Orange, ginger and lime', '65.00', 'drink'), hero('Live music', 'Live music on Friday', 'Doors open at 19:00', 'party')]; }],
    ['Ice cream shop', F, own('#ffe9f0', '#b0265a'), 'Flavours, sizes and a summer offer', function () { return [
      menu('Ice cream', '#Sizes;One scoop|25.00;Two scoops|42.00;Three scoops|55.00;#Flavours;Vanilla;Chocolate;Strawberry;Mint;Salted caramel;Mango sorbet'),
      hero('Summer', 'Cool down here', 'Twelve flavours, made by us', 'ice'), offer('Family tub', 'Family tub', 'Pick any three flavours', '120.00', 'ice')]; }],
    ['Shop sale', B, own('#14181f', '#ff6b57'), 'Sale, new arrivals and opening hours', function () { return [
      offer('Sale', 'Big sale', 'This week only, while stocks last', '30% off', 'bag'), three('New in', 'New this week', [['bag', 'Bags', 'from 199.00'], ['flower', 'Gifts', 'from 49.00'], ['cup', 'Sports', 'from 99.00']]), until('Ends today', 'Sale ends in', '18:00', 'Pay at any till', 'The sale is over. Thank you!'), welcome('Hours', 'Open until 18:00', 'Saturday until 14:00', 'Gift cards at the till\nFree parking for customers')]; }],
    ['Hair and beauty salon', B, own('#fbeef0', '#9c2f55'), 'Price list, offers and booking', function () { return [
      menu('Price list', '#Hair;Cut and blow-dry|280.00;Men’s cut|150.00;Colour|650.00;Highlights|850.00;#Beauty;Manicure|180.00;Pedicure|220.00;Facial|350.00'),
      offer('Offer', 'Wash, cut and style', 'Monday to Wednesday', '249.00', 'scissors'), hero('New look', 'Time for a new look?', 'Ask us for free advice', 'scissors'), scan('Book your next visit', 'Scan and pick a time')]; }],
    ['Gym', B, own('#101418', '#ff7a45'), 'Class times, membership and tips', function () { return [
      menu('Classes today', '#Morning;Spinning|06:00;Yoga|07:30;Strength|09:00;#Evening;Boxing|17:00;Spinning|18:00;Stretching|19:30'),
      offer('Join', 'Join this month', 'No joining fee, stop any time', '399.00', 'gym'), points('Good habits', 'Train safely', ['Warm up for five minutes', 'Drink water often', 'Wipe down the equipment', 'Ask us if you are not sure'], 'gym'), welcome('Hours', 'Open from 05:00', 'Every day until 21:00', 'Bring a friend for free on Friday\nTowels at the front desk')]; }],
    ['Clinic waiting room', B, 'paper', 'Calm information while people wait', function () { return [
      welcome('Welcome', 'Welcome', 'Please tell the front desk that you are here', 'Please keep your phone on silent\nWater is next to the door'), points('Before your visit', 'Have these ready', ['Your ID card', 'Your medical aid card', 'A list of your medicines'], 'heart'),
      menu('Opening hours', '#Doctors;Monday to Friday|08:00 – 17:00;Saturday|08:00 – 12:00;Sunday|Closed;#Emergency;Day and night|Ask the front desk'), hero('Check-up', 'Time for a check-up?', 'Book one at the front desk', 'heart')]; }],
    ['Estate agent', B, 'navy', 'Homes for sale and to rent', function () { return [
      offer('Home of the week', 'Three-bedroom home', 'Garden, garage and quiet street', '1 850 000', 'house'), three('More homes', 'New on the market', [['house', 'Two bedrooms', '980 000'], ['house', 'Family home', '2 400 000'], ['key', 'To rent', '8 500 a month']]), hero('Sell with us', 'Thinking of selling?', 'We value your home for free', 'key'), scan('See all our homes', 'Scan to look inside')]; }],
    ['Flower shop', B, 'garden', 'Bouquets, prices and special days', function () { return [
      menu('Bouquets', '#Fresh today;Mixed bouquet|180.00;Twelve roses|320.00;Sunflowers|150.00;Tulips|160.00;#Extras;Card|25.00;Vase|120.00;Delivery|60.00'), offer('Special', 'Flowers of the week', 'Picked this morning', '150.00', 'flower'), hero('Weddings', 'Getting married?', 'Let us do your flowers', 'flower')]; }],
    ['Hotel lobby', B, own('#14233a', '#e6c06a'), 'Welcome, today’s plan and Wi‑Fi', function () { return [
      welcome('Welcome', 'Welcome to our hotel', 'We hope you enjoy your stay', 'Check-out is at 10:00\nTaxis: ask the front desk'), menu('Open from', '#Restaurant;Breakfast|06:30;Lunch|12:00;Dinner|18:00;#Relax;Pool|08:00;Spa|09:00;Bar|16:00'),
      points('Good to know', 'Good to know', ['Free Wi‑Fi: ask for the password', 'Breakfast is on the ground floor', 'Dial 9 for the front desk'], 'key'), offer('Spa', 'Relax at the spa', 'Massage, 60 minutes', '450.00', 'flower')]; }],
    ['Event or church', B, own('#221a3d', '#ffc83d'), 'Programme, welcome and what comes next', function () { return [
      welcome('Welcome', 'Good to see you', 'Please find a seat, we start soon', 'Coffee afterwards in the hall\nPhones on silent, please'), menu('Programme', '#Today;Welcome|09:00;Main talk|09:30;Coffee|10:30;Groups|11:00;#This week;Youth evening|Friday 18:00;Family day|Saturday 10:00'), until('Starts soon', 'We start in', '09:00', 'Welcome, everyone', 'We have started'), hero('Family day', 'Family day on Saturday', 'Food, games and music', 'party')]; }],
    ['Office reception', O, 'navy', 'Greet visitors and show the way', function () { return [
      welcome('Welcome', 'Welcome, visitors', 'Please sign in at the front desk', 'Wi‑Fi for guests: ask us\nParking tickets are stamped here'), menu('Who is where', '#Ground floor;Front desk|Room 1;Meeting rooms|2 – 6;#First floor;Sales|Room 101;Finance|Room 110;#Second floor;Management|Room 201;IT help|Room 215'), hero('About us', 'We are glad you are here', 'Coffee is on your left', 'coffee')]; }],
    ['Staff news', O, 'slate', 'News, birthdays and team days', function () { return [
      points('This week', 'This week', ['Monday: team meeting at 09:00', 'Wednesday: safety training', 'Friday: we close at 15:00'], 'hands'), hero('Birthday', 'Happy birthday, Alex!', 'Cake in the kitchen at 10:00', 'party'), hero('Team day', 'Team day on the 14th', 'Put your name on the list', 'hands'), hero('Well done', 'Employee of the month', 'Sam, for helping every customer', 'cup')]; }],
    ['School', O, own('#12324a', '#ffc83d'), 'Timetable, notices and achievements', function () { return [
      welcome('Good morning', 'Good morning, everyone', 'School starts at 07:45', 'Library open until 16:00\nBring your sports clothes on Thursday'), menu('Today', '#Morning;Assembly|07:45;First break|10:15;#Afternoon;Lunch|12:30;Sports|14:00;Homework club|15:00'), points('Remember', 'Remember', ['Hand in your forms by Friday', 'Test week starts on Monday', 'Read for 20 minutes a day'], 'book'), hero('Well done', 'Well done, team!', 'First place at the sports day', 'cup')]; }],
    ['Server room', N, own('#0f1620', '#4fd1a5'), 'What is working and what isn’t', function () { return [
      { type: 'servers', name: 'Server check', title: 'Server check', pc: true, every: 30, secs: 20, rows: rows('Website;Mail;Files;Backup', ['name']) }, numbers('Today', 'Working|99.9|%|99.5|99;Open alerts|2||3|6;Last backup|4|hours|12|24;Free space|38|%|20|10'), points('If something is red', 'If something is red', ['Check the power and the cable', 'Tell the person on duty', 'Write down the time'], 'helmet')]; }],
    ['Sales team', N, 'navy', 'Targets, the race and a goal', function () { return [
      numbers('This month', 'Sales|128;New customers|14;Target reached|82|%|75|50;Open offers|23'), work('Sales by person', 'Alex|18|20;Sam|22|20;Kim|11|20;Robin|15|20'), hero('Goal', '20 more to our goal', 'Then lunch is on the company', 'cup')]; }],
    ['Support desk', N, 'slate', 'Open tickets and who is busy', function () { return [
      numbers('Tickets today', 'Open|23||20|40;Solved|41;Waiting time|8|min|10|20;Happy customers|96|%|90|80'), work('Who is busy', 'Alex|6|10;Sam|9|10;Kim|12|10;Robin|4|10'), welcome('Duty', 'On duty today: Alex', 'Until 17:00, then Sam', 'Update the ticket before you go home\nStand-up at 09:00')]; }],
    ['Factory and safety', N, own('#17191c', '#ffc83d'), 'Safe days, output and rules', function () { return [
      hero('Safe days', '124 days without an accident', 'Let’s keep it that way', 'helmet'), numbers('Output today', 'Made|1240;Target|1500;Faults|0.8|%|1|2;Machines running|7'), points('Safety first', 'Safety first', ['Wear your helmet and boots', 'Keep the exits clear', 'Report every fault at once'], 'helmet')]; }]
  ] };
})();
function templatesPart(d) {
  var mine = true; // use the user's own brand, if there is one
  function same(s) { return s; }
  function drawing(k) { return '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">' + TEMPLATES.art[k] + '</svg>'; }
  // Makes the whole board. Pictures still have only the name of their drawing, in e.art.
  function make(t) {
    var s = (mine ? d.brand : same)({ id: d.uid(), name: t[0], shape: 'wide', theme: typeof t[2] === 'string' ? t[2] : 'own', first: null, slides: [] }), last = null;
    if (typeof t[2] !== 'string' && !s.own) s.own = t[2];
    t[4]().forEach(function (c) {
      if (!c.when) delete c.when;
      var els = c.els; delete c.els; c = Object.assign({ id: d.uid(), x: 0, y: 0, next: null }, c); if (els) c.els = d.elements(els);
      if (last) last.next = c.id; else s.first = c.id; s.slides.push(c); last = c;
    });
    return s;
  }
  function look(box, s, i) { // a small picture of one card
    var c = s.slides[i]; mount(box, c, s);
    var arts = (c.els || []).filter(function (e) { return e.type === 'media'; });
    [].forEach.call(box.querySelectorAll('.e-none'), function (n, k) { var p = h('img', { alt: '', src: 'data:image/svg+xml,' + encodeURIComponent(drawing(arts[k].art)) }); p.style.objectFit = 'contain'; n.parentNode.replaceChild(p, n); });
  }
  // Turns the drawings into normal pictures, which anyone can swap for a photo of their own.
  function pictures(s) {
    var names = [], all = [];
    s.slides.forEach(function (c) { (c.els || []).forEach(function (e) { if (e.art) { all.push(e); if (names.indexOf(e.art) < 0) names.push(e.art); } }); });
    if (!names.length) return Promise.resolve(s);
    return host.addFiles(names.map(function (n) { return new File([drawing(n)], n + '.svg', { type: 'image/svg+xml' }); }), function () {}).then(function (l) {
      all.forEach(function (e) {
        var m = l[names.indexOf(e.art)]; delete e.art; e.fit = 'contain';
        if (m && m.file) e.media = { file: m.file, name: m.name.replace('.svg', ' drawing'), r: 1, src: { from: 'Display Board Studio', by: 'Display Board Studio', lic: 'CC0 1.0' } };
      });
      return s;
    });
  }
  function open() {
    var group = '', box = h('div.boards.tpl'), bar = h('div.ideas'), busy = false, round = 0;
    var $mine = d.hasBrand() && h('label.check', null, h('input', { type: 'checkbox', checked: mine, onchange: function () { mine = this.checked; draw(); } }), 'Use my brand colours');
    var close = d.dialog('Pick a ready-made board', h('div', null, h('p.soft', null, 'Then change the words and prices. You can swap every picture for your own.'), bar, $mine, box), true);
    function use(t, b) {
      if (busy) return; busy = true; b.classList.add('busy');
      pictures(make(t)).then(function (s) { if (!box.isConnected) return; close(); d.start(s); d.toast('Ready. Press a card to change it.'); })
        .catch(function () { busy = false; b.classList.remove('busy'); d.toast('That board could not be made. Is the disk full?', true); });
    }
    function draw() {
      var turn = ++round, todo = [];
      bar.textContent = ''; box.textContent = '';
      [''].concat(TEMPLATES.groups).forEach(function (g) { bar.appendChild(h('button' + (g === group ? '.on' : ''), { 'aria-pressed': g === group ? 'true' : 'false', onclick: function () { group = g; draw(); } }, g || 'All')); });
      if (!group) box.appendChild(h('button.board.blank', { onclick: function () { close(); d.blank(); } }, h('div.pic', null, h('i', null, '+')), h('b', null, 'Empty board'), h('span', null, 'Start with nothing')));
      TEMPLATES.list.filter(function (t) { return !group || t[1] === group; }).forEach(function (t) {
        var pic = h('div.pic'), strip = h('div.trio'), b = h('button.board', { onclick: function () { use(t, b); } }, pic, strip, h('b', null, t[0]), h('span', null, t[3])); box.appendChild(b);
        for (var i = 0; i < 3; i++) strip.appendChild(h('div'));
        todo.push([t, pic, strip]);
      });
      todo.forEach(function (x) { x[1].style.height = x[1].clientWidth * 9 / 16 + 'px'; [].forEach.call(x[2].children, function (p) { p.style.height = p.clientWidth * 9 / 16 + 'px'; }); });
      (function next() { // one board at a time, so that the window opens at once and stays quick
        var x = todo.shift(); if (!x || turn !== round || !box.isConnected) return;
        var s = make(x[0]), n = s.slides.map(function (c, i) { return i; }), best = n.filter(function (i) { return (s.slides[i].els || []).some(function (e) { return e.art; }); })[0] || 0;
        look(x[1], s, best); n.filter(function (i) { return i !== best; }).slice(0, 3).forEach(function (i, k) { look(x[2].children[k], s, i); });
        setTimeout(next, 0);
      })();
    }
    draw();
  }
  return { open: open, make: make, pictures: pictures, look: look };
}
