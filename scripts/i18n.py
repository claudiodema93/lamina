"""Write i18n/en.json, the English every translation of the page is made from, by key. Run after changing a
technique's or a parameter's text, or a message:   uv run python scripts/i18n.py
tests/test_i18n.py fails while the file in the repo differs from what this writes.

  messages   the sentences a plan says: code → template (lamina/core/messages.py; a slice's `messages` gives the
             code and params of each sentence it shows)
  ui         what /api/modes describes, by key:
               <technique>.title / .description / .legend
               <technique>.<param>.label / .help / .section / .choice.<value>   (its own parameters)
               common.<param>.label / …                                          (every technique's, COMMON)
             A parameter's label is its name with spaces when it names none, as the form shows it; a choice with
             no label of its own shows its value."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "i18n" / "en.json"


def param_texts(scope, p) -> dict:
    out = {f"{scope}.{p.name}.label": p.label or p.name.replace("_", " ")}
    if p.help:
        out[f"{scope}.{p.name}.help"] = p.help
    if p.section:
        out[f"{scope}.{p.name}.section"] = p.section
    for c in p.choices:
        out[f"{scope}.{p.name}.choice.{c}"] = str(p.choice_labels.get(c, c))
    return out


def catalogue() -> dict:
    sys.path.insert(0, str(ROOT))
    from lamina.core.messages import MESSAGES
    from lamina.core.modes import COMMON, load_all
    ui = {}
    for p in COMMON:
        ui |= param_texts("common", p)
    for name, mode in sorted(load_all().items()):
        ui |= {f"{name}.title": mode.title, f"{name}.description": mode.description, f"{name}.legend": mode.legend}
        for p in mode.params:
            ui |= param_texts(name, p)
    return {"messages": dict(sorted(MESSAGES.items())), "ui": ui}


def document() -> str:
    return json.dumps(catalogue(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(document(), encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT)}")
