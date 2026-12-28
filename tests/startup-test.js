// SPDX-License-Identifier: GPL-2.0-or-later
//
// What starts with the session: the launchers in the autostart folders, in folders of its own, and what is made of what
// systemd says. gjs -m tests/startup-test.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const top = GLib.Dir.make_tmp('dockster-XXXXXX');
GLib.setenv('XDG_CONFIG_HOME', `${top}/own`, true);
GLib.setenv('XDG_CONFIG_DIRS', `${top}/system:${top}/less`, true);
const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('dockster@nicklestrange.github.io').get_uri();
const {add, readAutostart, remove, setOn} = await import(`${dir}/shared/autostart.js`);
const {needsCare, servicesFrom, unitOfApp, withStarters} = await import(`${dir}/shared/units.js`);

let failed = 0;
function check(name, ok, detail = '') {
    if (!ok)
        failed++;
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const path = (where, id) => `${top}/${where}/autostart/${id}.desktop`;
function put(where, id, lines) {
    GLib.mkdir_with_parents(`${top}/${where}/autostart`, 0o700);
    GLib.file_set_contents(path(where, id), `[Desktop Entry]\nType=Application\n${lines}\n`);
}
const said = (where, id) => GLib.file_test(path(where, id), GLib.FileTest.EXISTS) ? new TextDecoder().decode(GLib.file_get_contents(path(where, id))[1]) : null;
const all = () => readAutostart(['ubuntu', 'GNOME']), get = async id => (await all()).find(item => item.id === `${id}.desktop`);

check('no folders, no apps', (await all()).length === 0);
put('own', 'chat', 'Name=Chat\nName[de]=Plausch\nComment=Talk\nIcon=chat\nExec=chat --hidden %U');
put('own', 'off', 'Name=Off\nExec=off\nX-GNOME-Autostart-enabled=false');
put('own', 'gone', 'Name=Gone\nExec=gone\nHidden=true');
put('own', 'else', 'Name=Elsewhere\nExec=else\nOnlyShowIn=KDE;');
GLib.file_set_contents(`${top}/own/autostart/broken.desktop`, 'not a launcher');
GLib.file_set_contents(`${top}/own/autostart/notes.txt`, 'nor this');
put('system', 'updates', '# why\nName=Updates\nExec=updates\nNoDisplay=true');
put('system', 'never', 'Name=Never\nExec=never\nNotShowIn=GNOME;');
put('system', 'systemd', 'Name=By systemd\nExec=x\nX-systemd-skip=true');
put('system', 'missing', 'Name=Missing\nExec=x\nTryExec=there-is-no-such-program');
put('less', 'updates', 'Name=Less important\nExec=x');
put('less', 'menu', 'Name=Menu\nExec=menu');
const names = (await all()).map(({name, isOn}) => `${name}${isOn ? '' : ' off'}`).join();
check('those for this desktop, by name, and which are off', names === 'Chat,Gone off,Menu,Off off,Updates', names);
const chat = await get('chat'), updates = await get('updates');
check('what is one of the user’s can be removed, what is a part of the system can’t', chat.canRemove && !chat.isSystem && !updates.canRemove && updates.isSystem);

await setOn(chat, false);
check('off, and all else in it stays as it was', !(await get('chat')).isOn && ['Name[de]=Plausch', 'Exec=chat --hidden %U', 'X-GNOME-Autostart-enabled=false'].every(line => said('own', 'chat').includes(line)), said('own', 'chat'));
await setOn(await get('gone'), true);
check('one that was hidden comes on', (await get('gone')).isOn);
await setOn(updates, false);
const switched = await get('updates');
check('one of the system’s is switched off with a copy of the user’s', !switched.isOn && switched.isSystem && !switched.canRemove && said('own', 'updates') && !said('system', 'updates').includes('Autostart'), switched.name);
await setOn(switched, true);
check('and on again the copy goes', (await get('updates')).isOn && said('own', 'updates') === null, said('own', 'updates') ?? '');
put('own', 'updates', 'Name=Updates\nExec=updates --mine\nNoDisplay=true\nX-GNOME-Autostart-enabled=false');
await setOn(await get('updates'), true);
check('but not one with something else of the user’s in it', said('own', 'updates')?.includes('--mine'));

const was = said('own', 'chat'), bringBack = await remove(await get('chat'));
const isGone = said('own', 'chat') === null;
await bringBack();
check('removed, and brought back as it was', isGone && said('own', 'chat') === was);
GLib.mkdir_with_parents(`${top}/apps`, 0o700);
GLib.file_set_contents(`${top}/apps/music.desktop`, '[Desktop Entry]\nType=Application\nName=Music\nExec=music\nActions=new;\n\n[Desktop Action new]\nName=New\nExec=music new\n');
await add(`${top}/apps/music.desktop`);
check('an app added', (await get('music'))?.isOn && (await get('music')).canRemove);
const problem = await add(`${top}/own/autostart/notes.txt`).then(() => null, e => e.message);
check('what is no launcher isn’t', problem?.includes('no launcher'), problem ?? 'nothing');

// ---- systemd ----
check('what systemd calls an app', unitOfApp('org.gnome.Evolution-alarm-notify.desktop') === 'app-org.gnome.Evolution\\x2dalarm\\x2dnotify@autostart.service', unitOfApp('org.gnome.Evolution-alarm-notify.desktop'));
const file = (where, state) => ({path: where, state}), unit = (title, active = 'active', sub = 'running') => ({title, active, sub});
const usr = name => `/usr/lib/systemd/user/${name}`, own = '/home/me/.config/systemd/user';
const files = new Map([
    ['pipewire.service', file(usr('pipewire.service'), 'enabled')], ['pipewire.socket', file(usr('pipewire.socket'), 'enabled')],
    ['idle.service', file(usr('idle.service'), 'disabled')], ['later.service', file(usr('later.service'), 'enabled')],
    ['noisy.service', file(`${own}/noisy.service`, 'masked')], ['admin.service', file('/etc/systemd/user/admin.service', 'masked')],
    ['mine.service', file(`${own}/mine.service`, 'enabled')], ['mine-off.service', file(`${own}/mine-off.service`, 'disabled')],
    ['helper.service', file(usr('helper.service'), 'static')], ['keys.service', file(usr('keys.service'), 'static')],
    ['many@.service', file(usr('many@.service'), 'enabled')], ['other-name.service', file(usr('other-name.service'), 'alias')],
    ['app-chat@autostart.service', file('/run/x', 'generated')], ['dbus.service', file(usr('dbus.service'), 'static')],
    ['desk@one.service', file(usr('desk@one.service'), 'static')],
]);
const units = new Map([['pipewire.service', unit('Sound')], ['helper.service', unit('Helper')], ['keys.service', unit('Keys')],
    ['dbus.service', unit('Bus')], ['app-chat@autostart.service', unit('Chat')], ['desk@one.service', unit('Desk')],
    ['mine.service', unit('mine.service', 'active', 'exited')], ['later.service', unit('Later', 'inactive', 'dead')]]);
const more = new Map([['keys.service', {wantedBy: ['keys.target'], canStop: false}], ['helper.service', {wantedBy: ['pipewire.service']}],
    ['desk@one.service', {requiredBy: ['gnome-session@ubuntu.target']}]]);
const services = servicesFrom({files, units, more, own}), found = name => services.find(service => service.name === `${name}.service`);
const groups = services.map(({name, group}) => `${name.split('.')[0]}:${group}`).sort().join();
check('the services, and how each comes to run', groups === 'dbus:other,desk@one:session,helper:other,keys:session,later:session,mine-off:blocked,mine:session,noisy:blocked,pipewire:session', groups);
check('which run, and which can’t be stopped', found('pipewire').isRunning && !found('later').isRunning && !found('mine').isRunning && !found('keys').canStop && found('helper').canStop);
check('which the session needs, and which are for the desktop', found('dbus').isNeeded && found('desk@one').isNeeded && !found('pipewire').isNeeded && needsCare('pipewire.service') && !needsCare('later.service'));
check('a name where there is no better one', found('mine').title === 'mine' && found('pipewire').title === 'Sound');
check('those of the user’s own are switched another way', found('mine').isOwn && found('mine-off').isOwn && !found('noisy').isOwn);
check('with what would start it again', withStarters('pipewire.service', files).join() === 'pipewire.service,pipewire.socket');

Gio.Subprocess.new(['rm', '-r', top], 0).wait(null);
print(failed ? `${failed} failed` : 'startup: all as it should be');
System.exit(failed ? 1 : 0);
