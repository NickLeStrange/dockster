// SPDX-License-Identifier: GPL-2.0-or-later
//
// When an alarm rings. An alarm is {id, name, hour, minute, repeat, days, date, sound, gradual, on, at}:
//   repeat: 'once' (then it is removed), 'keep' (once, then it is off until switched on again), or 'days'
//   days: with 'days', which: 0 is Sunday, as in JavaScript
//   date: otherwise the day, 'YYYY-MM-DD', or '' for the next time it is that late
//   at: when it rings next, in ms, or 0

export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORKDAYS = [1, 2, 3, 4, 5], WEEKEND = [0, 6];
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const two = n => `${n}`.padStart(2, '0');
export const dayText = date => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** The next time after `now` (a Date), in ms; 0 if there is none. */
export function nextTime({hour, minute, repeat, days, date}, now) {
    const on = (y, m, d) => new Date(y, m, d, hour, minute).getTime();
    if (repeat !== 'days' && date) {
        const [y, m, d] = date.split('-').map(Number), at = on(y, m - 1, d);
        return at > now.getTime() ? at : 0;
    }
    for (let i = 0; i <= 7; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        const at = on(day.getFullYear(), day.getMonth(), day.getDate());
        if (at > now.getTime() && (repeat !== 'days' || days.includes(day.getDay())))
            return at;
    }
    return 0;
}

const same = (a, b) => a.length === b.length && b.every(day => a.includes(day));

/** How often, in words. */
export function repeatText({repeat, days}) {
    if (repeat === 'once')
        return 'Once, then removed';
    if (repeat === 'keep')
        return 'Once, then kept';
    if (same(days, EVERY_DAY))
        return 'Every day';
    if (same(days, WORKDAYS))
        return 'Weekdays';
    if (same(days, WEEKEND))
        return 'Weekends';
    return [...WORKDAYS, 6, 0].filter(day => days.includes(day)).map(day => NAMES[day]).join(', ');
}

/** 'today', 'tomorrow', or the day. */
export function whenText(at, now) {
    const day = new Date(at), midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const ahead = Math.round((midnight(day) - midnight(now)) / 86400000);
    if (ahead < 2)
        return ['today', 'tomorrow'][Math.max(0, ahead)];
    return new Intl.DateTimeFormat('en-GB', {weekday: 'short', day: 'numeric', month: 'short'}).format(day);
}

/** So many ms as '5:03' or '1:05:03'. */
export function spanText(ms) {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600);
    return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`;
}
