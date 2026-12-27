// SPDX-License-Identifier: GPL-2.0-or-later
//
// A bubble or menu (popup.js) in the user's colours. GNOME draws box and arrow in one colour, so here both are drawn
// instead.

import Cairo from 'cairo';
import St from 'gi://St';

import {mainColour, PanelSkin, setUnblurred} from './panelSkin.js';

const {TOP, BOTTOM, LEFT} = St.Side;

export class BubbleSkin {
    /** box: GNOME's box pointer; content: what is in it, in a layer of its own */
    constructor(box, content) {
        this._box = box;
        this._content = content;
        this._skin = new PanelSkin();
        this._skin.connect('blurred-changed', () => this._repaint());
        content.get_parent().insert_child_below(this._skin, content);
        box._border.connectObject('repaint', area => this._drawArrow(area), this);
        setUnblurred(content, true);
    }

    get actor() {
        return this._skin;
    }

    get blurred() {
        return this._skin.blurred;
    }

    setLook(look) {
        this._look = look;
        this._skin.setLook(look);
        this._repaint();
    }

    _repaint() {
        if (this._box.get_stage()) // (else it is painted once it shows)
            this._box._border.queue_repaint();
    }

    /** None at a blur, which has no arrow. */
    _drawArrow(area) {
        const cr = area.get_context();
        const [w, h] = area.get_surface_size();
        const node = this._box.get_theme_node();
        const [rise, base] = ['-arrow-rise', '-arrow-base'].map(name => node.get_length(name));
        const side = this._box.arrowSide;
        const at = this._box._arrowOrigin;
        if (!this.blurred) {
            const upright = side === TOP || side === BOTTOM, first = side === TOP || side === LEFT;
            const far = first ? rise : (upright ? h : w) - rise, tip = first ? 0 : far + rise;
            cr.identityMatrix(); // (GNOME has moved it)
            cr.newPath(); // (and may have left its own shape, with sharp corners)
            [[at - base / 2, far], [at, tip],
                [at + base / 2, far]].forEach(([along, out]) => cr.lineTo(...upright ? [along, out] : [out, along]));
            cr.setOperator(Cairo.Operator.SOURCE);
            cr.setSourceRGBA(...mainColour(this._look).map(c => c / 255), this._look.opacity);
            cr.fill();
        }
        cr.$dispose();
    }

    destroy() {
        this._box._border.disconnectObject(this);
        setUnblurred(this._content, false);
        this._skin.destroy();
    }
}
