// SPDX-License-Identifier: GPL-2.0-or-later
//
// The button with the apps there is no room for on the dock (fit.js), so that icons keep their size: a click fans them
// out, as an app folder does its apps. First those go that aren't pinned, the one used longest ago before the others;
// then, if they must, the last of the pinned ones.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {AppGroupIcon, AppGroupItem} from './appGroups.js';
import {DockPopup} from './popup.js';
import {Stack} from './stack.js';
import {scaleFactor} from './util.js';

const TEXT = 0.36; // of the icon's size

const lastUse = app => Math.max(0, ...app.get_windows().map(window => window.get_user_time()));

class MoreAppsStack extends Stack {
    constructor(icon, source) {
        super(icon.dock, source);
        this._icon = icon;
        this.header.add_child(new St.Label({text: icon.title, style_class: 'dockster-stack-title', x_expand: true}));
    }

    load() {
        this.fill(this._icon.apps.map(app => new AppGroupItem(this._icon, app)));
    }

    open(animate) {
        const opening = !this.isOpen;
        super.open(animate);
        if (opening)
            this.load(); // (once it shows: its rows have no height before)
    }
}

export const MoreAppsIcon = GObject.registerClass(
class MoreAppsIcon extends AppGroupIcon {
    constructor(dock) {
        super(dock, null, []);
        this.visible = false;
        this._gone = []; // the icons that aren't on the dock because of it
    }

    get title() {
        return _('More apps');
    }

    holds(appId) {
        return this.visible && this.apps.some(app => app.get_id() === appId);
    }

    /** All that doesn't show now, but may soon. */
    get waiting() {
        return [...this._gone, this];
    }

    /** How many there are */
    makePicture(size) {
        const px = size * scaleFactor(), edge = Math.round(size * 0.06);
        const picture = new St.Widget({width: px, height: px, layout_manager: new Clutter.BinLayout()});
        const label = new St.Label({
            text: `+${this.apps.length}`,
            style_class: 'dockster-group-tile dockster-more-apps',
            style: `border-radius: ${Math.round(size * 0.22)}px; margin: ${edge}px; ` +
                `font-size: ${Math.round(size * TEXT)}px;`,
            x_expand: true,
            y_expand: true,
        });
        const {CENTER} = Clutter.ActorAlign;
        label.clutter_text.set({x_expand: true, x_align: CENTER, y_align: CENTER});
        picture.add_child(label);
        return picture;
    }

    sync() {
        if (this.apps.length)
            super.sync();
    }

    makeStack() {
        return new MoreAppsStack(this, this.menuSource);
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        menu.addAction(_('Dockster Settings…'), () => this.dock.openSettings('dock'));
        return menu;
    }

    // ---- What there is room for ----

    /**
     * px along the dock, with the room beside it. ratio: how much larger icons will be than now; narrower: px that a
     * title could do without
     */
    _lengthOf(item, ratio = 1, narrower = 0) {
        const {dock} = this, spacing = dock.get_theme_node().get_length('spacing');
        const [, length] = dock.vertical ? item.get_preferred_height(-1) : item.get_preferred_width(-1);
        const grows = dock.skin?.on ? length + spacing : dock.vertical ? item.image.height : item.image.width;
        return length + spacing + grows * (ratio - 1) - (item.frame.hasTitle ? narrower : 0);
    }

    /** px that all would take more than what shows now */
    get extra() {
        return this._gone.reduce((sum, icon) => sum + this._lengthOf(icon), 0) -
            (this.visible ? this._lengthOf(this) : 0);
    }

    /** The icons there is no room for */
    get gone() {
        return this._gone;
    }

    /** The first to go first: each with the icons of the app's other windows. What is in use stays. */
    get _candidates() {
        const {icons, runningIcons, windowIcons} = this.dock, order = this.dock.get_children();
        const others = [...runningIcons].sort((a, b) => lastUse(a.app) - lastUse(b.app));
        const pinned = icons.filter(icon => !runningIcons.includes(icon))
            .sort((a, b) => order.indexOf(b) - order.indexOf(a));
        const all = [...others, ...pinned.filter(icon => !icon.windows.length),
            ...pinned.filter(icon => icon.windows.length)];
        // (while nothing is in use, as between two windows, what was last still counts)
        this._used = global.display.focus_window ?? this._used;
        return all.filter(({app}) => !app.get_windows().includes(this._used))
            .map(icon => [icon, ...windowIcons.all.filter(({app}) => app === icon.app)]);
    }

    /**
     * Makes room for `over` px: as many go in here as must. ratio, narrower: as for _lengthOf(). Returns the px that are
     * still too many.
     */
    makeRoom(over, ratio = 1, narrower = 0) {
        const gone = [];
        let left = over;
        if (over > 0) {
            left += this._lengthOf(this, ratio);
            for (const icons of this._candidates) {
                if (left <= 0)
                    break;
                gone.push(...icons);
                left -= icons.reduce((sum, icon) => sum + this._lengthOf(icon, ratio, narrower), 0);
            }
        }
        this._put(gone);
        return Math.max(0, left);
    }

    _put(gone) {
        const {_gone: before, dock} = this;
        if (gone.length !== before.length || gone.some(icon => !before.includes(icon))) {
            before.filter(icon => !gone.includes(icon) && dock.appIcons.includes(icon)).forEach(icon => icon.show());
            gone.forEach(icon => {
                dock.previews.forget(icon);
                icon.hide();
            });
            this._gone = gone;
            this.visible = gone.length > 0;
            dock.skin?.sync();
        }
        // (in the order they would have on the dock)
        const apps = dock.icons.filter(icon => gone.includes(icon)).map(({app}) => app);
        this.update({}, apps);
        if (!apps.length)
            this.stack?.close();
    }

    /** An icon is destroyed: it is no longer known here. */
    forget(icon) {
        this._gone = this._gone.filter(other => other !== icon);
    }
});
