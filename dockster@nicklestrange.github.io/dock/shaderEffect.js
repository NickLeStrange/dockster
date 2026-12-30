// SPDX-License-Identifier: GPL-2.0-or-later
//
// An effect the graphics card draws, from code of ours in GLSL. GNOME 51 has another class for this than those before.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';

/** Up to GNOME 50. */
const makeOld = () => GObject.registerClass({GTypeName: 'DocksterShaderEffect'},
class ShaderEffect extends Shell.GLSLEffect {
    vfunc_build_pipeline() {
        this.add_glsl_snippet(Cogl.SnippetHook.FRAGMENT, this.declarations, this.code, true);
    }

    /** value: a number, or a few of them */
    set(name, value) {
        const values = [value].flat();
        this._places ??= new Map();
        if (!this._places.has(name))
            this._places.set(name, this.get_uniform_location(name));
        this.set_uniform_float(this._places.get(name), values.length, values);
    }
});

const makeNew = () => GObject.registerClass({GTypeName: 'DocksterShaderEffect'},
class ShaderEffect extends Clutter.ShaderEffect {
    vfunc_get_static_snippet() {
        const snippet = Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, this.declarations, null);
        snippet.set_replace(this.code);
        return snippet;
    }

    set(name, value) {
        const values = [value].flat();
        this.set_uniform_float(name, values.length, values);
    }
});

/** With `declarations` and `code` of its own: that sets cogl_color_out. */
export const ShaderEffect = Shell.GLSLEffect ? makeOld() : makeNew();
