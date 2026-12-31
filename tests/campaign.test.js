// Social media export: when to remind, and the message.
const c = require('../ui/campaign.js'), a = require('assert'), at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const week = { kind: 'week', days: [5], time: '11:00' }, once = { kind: 'once', date: '2026-12-28', time: '09:30' }; // 25 December 2026 is a Friday
a.deepEqual(c.times(week, at(25, 10), 2), [at(25, 11), new Date(2027, 0, 1, 11).getTime()]); a.deepEqual(c.times(week, at(25, 11), 1), [new Date(2027, 0, 1, 11).getTime()]);
a.deepEqual(c.times({ ...week, till: '2026-12-31' }, at(25, 10), 9), [at(25, 11)]); a.deepEqual(c.times({ ...week, days: [] }, at(25, 10), 9), []); a.deepEqual(c.times(null, 0, 9), []);
a.deepEqual(c.times(once, at(25, 10), 9), [at(28, 9, 30)]); a.deepEqual(c.times(once, at(29, 0), 9), []);
a.equal(c.due({ plan: week, set: at(24, 0) }, at(25, 12)), at(25, 11)); a.equal(c.due({ plan: week, set: at(25, 11, 30) }, at(25, 12)), 0); a.equal(c.due({ plan: week, set: at(20, 0), done: at(25, 11, 5) }, at(25, 12)), 0);
a.equal(c.due({ plan: week, set: at(20, 0) }, at(28, 12)), 0); a.equal(c.due({ plan: once, set: at(20, 0) }, at(30, 12)), at(28, 9, 30));
a.deepEqual(c.next({ plan: week, done: at(25, 9) }, at(25, 9, 30), 1), [new Date(2027, 0, 1, 11).getTime()]); a.equal(c.due({ plan: week, set: at(20, 0), done: at(25, 9) }, at(25, 12)), 0);
a.equal(c.message({ text: ' Hi ', code: 'FRIDAY10', link: 'https://example.com' }), 'Hi\n\nShow this code: *FRIDAY10*\n\nhttps://example.com'); a.equal(c.message({ text: '', code: '', link: '' }), '');
a.equal(c.plain('*Hi* _you_, R5 * 2\nhttps://a.com/x_y_z*b*'), 'Hi you, R5 * 2\nhttps://a.com/x_y_z*b*'); a.equal(c.plain('snake_case_name'), 'snake_case_name');
console.log('campaign ok');
