// Times of day: what is due, and when nothing shows.
const d = require('../ui/data.js'), a = require('assert'), at = (day, h, m = 0) => new Date(2023, 0, 1 + day, h, m), on = (from, to, days = []) => ({ when: { from, to, days } });
a.ok(d.isDue(on('06:00', '11:00').when, at(1, 6))); a.ok(!d.isDue(on('06:00', '11:00').when, at(1, 11)));
a.ok(d.isDue(on('22:00', '02:00', [5]).when, at(6, 1))); a.ok(!d.isDue(on('22:00', '02:00', [5]).when, at(5, 1))); // Friday night goes on into Saturday
a.deepEqual(d.gapsOf([{}]), []); a.deepEqual(d.gapsOf([on('06:00', '11:00'), on('11:00', '16:00'), on('16:00', '06:00')]), []);
a.deepEqual(d.gapsOf([on('06:00', '22:00')]), [{ from: 0, to: 360, days: [0, 1, 2, 3, 4, 5, 6] }, { from: 1320, to: 1440, days: [0, 1, 2, 3, 4, 5, 6] }]);
a.deepEqual(d.gapsOf([on('00:00', '00:00', [1, 2, 3, 4, 5])]), [{ from: 0, to: 1440, days: [0, 6] }]); a.equal(d.gapsOf([{ hidden: true }])[0].days.length, 7);
console.log('schedule ok');
