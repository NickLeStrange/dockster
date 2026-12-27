# SPDX-License-Identifier: GPL-2.0-or-later
#
# The texts that Dockster can show, from its code: those in _(), n_() and N_(), and all in the lists of names.
# Prints what a translation lacks, or has no use for:  python3 tests/texts.py [language]
# With --list: every text, as JSON.
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CODE = ROOT / "dockster@nicklestrange.github.io"
# Lists whose texts are translated where they are shown.
LISTS = ["prefs/choices.js", "prefs/lookNames.js", "shared/widgetNames.js", "shared/categories.js", "shared/gradients.js",
         "shared/alarmSounds.js", "shared/noteText.js"]
STRING = r"""(?:'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")"""
JOINED = rf"{STRING}(?:\s*\+\s*{STRING})*"
KEEPS = {"GNOME", "GitHub", "Utility", "Game", "AudioVideo", "Audio"}  # a name, and kinds of apps as desktop files have them


def value(source):
    parts = re.findall(STRING, source)
    return "".join(re.sub(r"\\(.)", lambda m: {"n": "\n"}.get(m[1], m[1]), part[1:-1]) for part in parts)


def texts():
    """{English text: whether it goes with a number}, in the order of the code."""
    found = {}
    for path in sorted(CODE.glob("*/*.js")):
        code = re.sub(r"^\s*(//|/?\*).*$", "", path.read_text(), flags=re.M)
        for _one, many in re.findall(rf"\bn_\(\s*({JOINED}),\s*({JOINED})", code):
            found[value(many)] = True
        for text in re.findall(rf"(?<![\w$])N?_\(\s*({JOINED})", code):
            found.setdefault(value(text), False)
        for choice in re.findall(rf"(?<![\w$.])_\([^'\"()]*\? ({STRING}) : ({STRING})\)", code):
            for text in choice:
                found.setdefault(value(text), False)
        if str(path.relative_to(CODE)) in LISTS:
            for text in re.findall(JOINED, re.sub(r"^import .*$", "", code, flags=re.M)):
                if re.search(r"[A-Z] ?[a-z]|[a-z] [a-z]|^[a-z].*\.$", value(text)) and not re.match(r"[\w-]+/", value(text)):
                    found.setdefault(value(text), False)
    return {text: counted for text, counted in found.items() if text and text not in KEEPS}


def names(text):
    return sorted(set(re.findall(r"\{\w+\}", text)))


def problems(language, wanted):
    path = CODE / "translations" / f"{language}.json"
    own = json.loads(path.read_text())
    found = [f"{language}: lacks {text!r}" for text in wanted if text not in own]
    for text, translation in own.items():
        if text not in wanted:
            found.append(f"{language}: nothing says {text!r}")
            continue
        if isinstance(translation, dict) != wanted[text]:
            found.append(f"{language}: {text!r} should {'' if wanted[text] else 'not '}go by number")
            continue
        for form in translation.values() if wanted[text] else [translation]:
            if not form.strip():
                found.append(f"{language}: {text!r} is empty")
            # The number itself may be left out, as in "one note"; the word clock goes by either hour.
            loose = {"{count}"} if wanted[text] else {"{hour}", "{next}"}
            if set(names(form)) ^ set(names(text)) - loose and set(names(form)) - loose != set(names(text)) - loose:
                found.append(f"{language}: {text!r} has {names(text)}, its translation {names(form)}")
    return found


if __name__ == "__main__":
    every = texts()
    if sys.argv[1:] == ["--list"]:
        print(json.dumps(every, ensure_ascii=False, indent=1))
        sys.exit()
    languages = sys.argv[1:] or sorted(path.stem for path in (CODE / "translations").glob("*.json"))
    bad = [problem for language in languages for problem in problems(language, every)]
    offered = set(re.findall(r"\['(\w+)',\s*'", (CODE / "shared/language.js").read_text()))
    bad += [f"shared/language.js doesn't have {language}" for language in languages if language not in offered]
    bad += [f"no translation {language}" for language in offered - {path.stem for path in (CODE / "translations").glob("*.json")}]
    print("\n".join(f"FAIL {problem}" for problem in bad) or f"PASS {len(every)} texts, in {len(languages)} translations")
    sys.exit(bool(bad))
