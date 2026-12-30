// SPDX-License-Identifier: GPL-2.0-or-later
//
// The fly-out: an arrow (or another small mark, shared/arrowLooks.js), with the widgets that aren't needed all the time
// kept behind it. A click fans them out, as an app folder does its apps (stack.js). They are the very same widgets, so
// every click and turn of the wheel does what it does on the dock; what they open points at the arrow, in place of the
// fly- out. The arrow is there while a widget is (`taskbar-places`, or `dock-fly-out` on a dock): dropped on another
// widget, on the arrow, or put in from its menu or the settings. Out again it is dragged; the last one that is left
// goes back by itself (docks.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {canFlyOut, FLY_OUT, IN_FLY_OUT} from '../shared/layout.js';
import {Face} from './face.js';
import {DockItem} from './item.js';
import {addPlaces} from './places.js';
import {DockPopup} from './popup.js';
import {arrow} from './reading.js';
import {ITEM_ICON, itemLabel, Stack} from './stack.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {drawArrow} from '../shared/arrowLooks.js';
import {isLight} from '../shared/colours.js';
import {_} from '../shared/language.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';

const TITLE = 360; // px, at most: a longer one goes on several lines
const ASPECT = 0.6; // of the arrow: how wide for its height
const ARROWS = {bottom: 'go-up', top: 'go-down', left: 'go-next', right: 'go-previous'};
const [ON_LIGHT, ON_DARK] = [[40, 40, 40], [255, 255, 255]];

/** For the widgets in the fly-out, their dock. */
class Host {
    constructor(flyOut) {
        const {dock} = flyOut;
        this._flyOut = flyOut;
        this._dock = dock;
        this.docks = dock.docks;
        this.settings = dock.settings;
        this.menuManager = dock.menuManager;
        this.vertical = false; // (as wide as they like)
        this.iconSize = ITEM_ICON;
        this.iconZoomMax = 1;
        this.placement = {shownRect: () => dock.vertical ? {width: 0, height: 0} : dock.placement.shownRect()};
        this.previews = {
            close: () => {
                dock.previews.close();
                flyOut.stack.close();
            },
            hoverChanged: () => flyOut.stack.syncTitle(),
            syncLabel: () => flyOut.stack.syncTitle(),
        };
        this.iconDrops = {makeDraggable: (icon, begun = () => {}) => dock.iconDrops.makeDraggable(icon, () => {
            flyOut.stack.close();
            begun();
        })};
    }

    get autohide() {
        return this._dock.autohide;
    }

    edgeRect() {
        return this._dock.edgeRect();
    }

    get_resource_scale() {
        return this._dock.get_resource_scale();
    }

    get monitor() {
        return this._dock.monitor;
    }

    get monitorIndex() {
        return this._dock.monitorIndex;
    }

    get side() {
        return this._dock.side;
    }

    sideFor() {
        return this.side;
    }

    /** What their menus and panels point at. */
    get menuSource() {
        return this._flyOut.menuSource;
    }

    get ink() {
        return this._flyOut.stack.onLight ? ON_LIGHT : ON_DARK;
    }

    windowsFor(app) {
        return this._dock.windowsFor(app);
    }

    openSettings(page) {
        this._dock.openSettings(page);
    }
}

/** The widgets, each with its name; the title says what the one under the pointer has to say. */
class FlyOutStack extends Stack {
    constructor(flyOut) {
        super(flyOut.dock, flyOut);
        this._flyOut = flyOut;
        this._title = new St.Label({
            style_class: 'dockster-stack-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._title.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
        this.header.add_child(this._title);
    }

    /** The bubble is light: what is drawn on it has to be dark. */
    get onLight() {
        return Boolean(this._onLight);
    }

    syncTitle() {
        if (!this.isOpen)
            return; // (the widgets may be on their way out)
        const over = this._flyOut.widgets.find(widget => widget.hover);
        this._title.text = this._titleFor(over);
    }

    _titleFor(widget) {
        return widget?.labelText ? widget.labelText.split('\n').join(' · ') : _('Widgets');
    }

    /** Room for the longest title, so that nothing moves away from the pointer when it says something else. */
    _makeRoom() {
        const title = this._title;
        const all = [null, ...this._flyOut.widgets].map(widget => this._titleFor(widget));
        const most = measure => Math.max(...all.map(text => {
            title.text = text;
            return measure();
        }));
        title.set_size(-1, -1);
        // (numbers get longer)
        const width = Math.min(TITLE * scaleFactor(), Math.ceil(most(() => title.get_preferred_width(-1)[1]) * 1.1));
        title.set_size(width, most(() => title.get_preferred_height(width)[1]));
    }

    open(animate) {
        const opening = !this.isOpen;
        super.open(animate);
        if (opening)
            this.load(); // (once it shows: its rows have no height before)
    }

    load() {
        this.takeOut();
        const light = isLight(this.colour);
        toggleStyleClass(this.box, 'dockster-light', light);
        const {widgets} = this._flyOut;
        if (light !== this._onLight) {
            this._onLight = light;
            widgets.forEach(widget => widget.refresh());
        }
        this.fill(widgets.map(widget => {
            const cell = new St.BoxLayout({style_class: 'dockster-fly-out-item',
                orientation: Clutter.Orientation.VERTICAL});
            widget.x_align = Clutter.ActorAlign.CENTER;
            cell.add_child(widget);
            const label = itemLabel(_(WIDGET_NAMES[widget.key]));
            // the names on one line, however tall the widgets
            [label.y_expand, label.y_align] = [true, Clutter.ActorAlign.END];
            cell.add_child(label);
            return cell;
        }));
        this._makeRoom();
        this.syncTitle();
    }

    /** The widgets out of their places, which go. */
    takeOut() {
        for (const cell of this.items) {
            const widget = cell.get_first_child();
            if (widget instanceof DockItem)
                cell.remove_child(widget);
        }
        this.clear();
    }
}

export const FlyOut = GObject.registerClass(
class FlyOut extends DockItem {
    constructor(dock) {
        super(dock, {name: _('More widgets')});
        this._widgets = [];
        this.host = new Host(this);
        this.stack = new FlyOutStack(this);
        this.sync();
        this.refresh();
    }

    get isLauncher() {
        return false;
    }

    get placeKey() {
        return FLY_OUT;
    }

    get labelText() {
        return _('More widgets');
    }

    /** Those in it, in order. */
    get widgets() {
        return this._widgets;
    }

    setWidgets(widgets) {
        if (widgets.length === this._widgets.length && widgets.every((widget, i) => widget === this._widgets[i]))
            return;
        this._widgets = widgets;
        if (this.stack.isOpen && widgets.length)
            this.stack.load();
        else
            this.stack.close();
    }

    makePicture(size) {
        const {vertical, position, ink, settings} = this.dock;
        const aspect = vertical ? 1 : ASPECT;
        const look = settings.get_string('fly-out-look');
        if (look !== 'arrow')
            return new Face(size * aspect, size,
                (cr, width, height) => drawArrow(cr, width, height, look, ink, position));
        const scale = scaleFactor();
        const icon = new St.Icon({icon_name: `${arrow(ARROWS[position], false)}-symbolic`,
            icon_size: Math.round(size * 0.4)});
        icon.set_size(size * aspect * scale, size * scale);
        return icon;
    }

    refresh() {
        this.setIconSize(this.dock.iconSize);
    }

    setIconSize(size) {
        this.image.setSize(size, this.dock.iconZoomMax, this.dock.vertical ? 1 : ASPECT);
    }

    activate() {
        this.stack.toggle();
    }

    makeMenu() {
        const {dock} = this, menu = new DockPopup(dock, this.menuSource);
        if (!dock.settings.get_boolean('locked'))
            menu.addAction(dock.isTaskbar ? _('Put All Back on the Taskbar') : _('Put All Back on the Dock'),
                () => dock.arrangement.emptyFlyOut());
        addPlaces(menu, dock, FLY_OUT);
        if (!menu.isEmpty())
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        menu.addAction(_('Widget Settings…'), () => dock.openSettings('menus'));
        return menu;
    }

    // ---- Widgets dropped on it ----

    describeDrop({placeKey}) {
        return placeKey && canFlyOut(placeKey) ? _('Keep it in the fly-out') : null;
    }

    takeDrop({key}) {
        this.dock.arrangement.setArea(key, IN_FLY_OUT);
    }

    destroy() {
        this.stack.destroy();
        super.destroy();
    }
});
