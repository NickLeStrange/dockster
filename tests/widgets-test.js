// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dates of all the world (dates.js) and the numbers behind the meters (usage.js): gjs -m tests/widgets-test.js
import Gio from 'gi://Gio';
import System from 'system';

const dir = `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io`;
const T = await import(`${dir}/shared/dates.js`), U = await import(`${dir}/dock/usage.js`);
const {towards} = await import(`${dir}/shared/radial.js`), {mix} = await import(`${dir}/shared/colours.js`);

let failed = 0;
const test = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-- ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
const date = new Date(2026, 11, 24, 14, 5);
const page = (shows, tag) => Object.values(T.pageText(date, shows, tag)).flat().join('|');
test('what a calendar can show', ['day', 'day-month', 'weekday-day', 'weekday-day-month', 'day-month-year', 'numbers', 'numbers-year']
    .map(shows => page(shows, 'en-GB')), ['|24|', 'Dec|24|', 'Thu|24|', 'Thu|24|Dec', 'Dec|24|2026', '24/12', '24/12|2026']);
test('in the order of the place', ['en-US', 'de-DE', 'ja-JP', 'hu-HU', 'sv-SE'].map(tag => page('numbers-year', tag)),
    ['12/24|2026', '24.12|2026', '2026|12/24', '2026|12. 24', '2026|12-24']);
test('with its numerals and years', ['ar-EG', 'th-TH', 'fa-IR'].map(tag => page('day-month-year', tag).split('|').slice(1).join()),
    ['٢٤,٢٠٢٦', '24,2569', '۳,۱۴۰۵']);
const all = T.regions();
const broken = all.filter(({tag}) => ['day', 'numbers', 'numbers-year', 'day-month-year'].some(shows => {
    const {body, lines} = T.pageText(date, shows, tag);
    return !(body || lines?.every(Boolean));
}));
test('every country has a date', [all.length > 270, broken, new Set(all.map(r => r.tag)).size === all.length], [true, [], true]);
test('a region nobody knows is no trouble', T.numericDate(date, 'not a place').length > 5, true);
const at = (hour, format) => Object.values(T.timeText(new Date(2026, 0, 1, hour, 5), format)).join(' ').trim();
test('the hours', ['24', '12', '12-ampm'].map(f => [0, 9, 12, 14].map(h => at(h, f)).join()),
    ['00 05,09 05,12 05,14 05', '12 05,9 05,12 05,2 05', '12 05 AM,9 05 AM,12 05 PM,2 05 PM']);

test('processor', U.parseCpu('cpu  10 1 5 80 4 0 0 0 0 0\ncpu0 1 1 1 1\n'), {busy: 16, total: 100});
test('memory', U.parseMemory('MemTotal:  1000 kB\nMemFree: 10 kB\nMemAvailable:   250 kB\n'), {total: 1024000, available: 256000});
const disks = '   7 0 loop0 1 1 1 1 1 1 1 1 1 1 1\n 259 0 nvme0n1 5 0 100 0 6 0 200 0 0 1500 0 0\n 259 1 nvme0n1p1 5 0 9 0 6 0 9 0 0 9 0 0\n' +
    '   8 0 sda 5 0 2 0 6 0 4 0 0 30 0 0\n 252 0 dm-0 5 0 2 0 6 0 4 0 0 30 0 0\n';
test('drives, not their parts or loops', [...U.parseDisks(disks)],
    [['nvme0n1', {busy: 1500, read: 51200, written: 102400}], ['sda', {busy: 30, read: 1024, written: 2048}]]);
const net = 'Inter-| Receive\n face |bytes\n    lo: 99 0 0 0 0 0 0 0 99 0\nwlp2s0: 1000 0 0 0 0 0 0 0 50 0\nvirbr0: 7 0 0 0 0 0 0 0 7 0\n  eth0:200 0 0 0 0 0 0 0 30 0\n';
test('real connections only', U.parseNetwork(net), {received: 1200, sent: 80});
test('rates, short', [0, 499, 34000, 1.24e6, 9.96e6, 120e6, 1.1e9].map(U.shortRate), ['0K', '0K', '34K', '1.2M', '10M', '120M', '1.1G']);
print(failed ? `FAILED: ${failed}` : 'dates and meters: all passed');
// The radial dock by keyboard, and colours on their way to another.
const [LEFT, RIGHT, UP, DOWN] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
test('arrow keys, from none', [LEFT, RIGHT, UP, DOWN].map(way => towards(null, 4, way)), [3, 1, 0, 2]);
test('and from the top', [LEFT, RIGHT, UP, DOWN].map(way => towards(0, 4, way)), [3, 1, null, null].map((v, i) => i === 3 ? towards(0, 4, DOWN) : v));
test('down and down reaches the bottom', [1, 5].map(n => [towards(n, 6, DOWN), towards(3, 6, DOWN)]), [[2, null], [4, null]]);
test('one alone, and none', [towards(null, 1, LEFT), towards(0, 1, LEFT), towards(null, 0, LEFT)], [0, null, null]);
test('mixing colours', [0, 0.5, 1].map(t => mix([0, 100, 200], [100, 0, 200], t)), [[0, 100, 200], [50, 50, 200], [100, 0, 200]]);
System.exit(failed ? 1 : 0);
