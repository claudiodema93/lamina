"""i18n/en.json, the English the page's translations are made from: up to date with the code, and holding every
text /api/modes describes under the key a page looks it up by."""
import pathlib
import sys

from fastapi.testclient import TestClient

from lamina.web import app as webapp

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import i18n  # noqa: E402


def test_en_json_is_what_the_code_says():
    assert (ROOT / "i18n" / "en.json").read_text(encoding="utf-8") == i18n.document(), "run: uv run python scripts/i18n.py"


def test_every_text_the_modes_describe_has_its_key():
    ui = i18n.catalogue()["ui"]
    for m in TestClient(webapp.app).get("/api/modes").json():
        assert ui[f"{m['name']}.title"] == m["title"] and ui[f"{m['name']}.legend"] == m["legend"]
        for scope, params in ((m["name"], m["params"]), ("common", m["common"])):
            for p in params:
                key = f"{scope}.{p['name']}"
                assert ui[f"{key}.label"] == (p["label"] or p["name"].replace("_", " "))
                assert ui.get(f"{key}.help", "") == p["help"] and ui.get(f"{key}.section", "") == p["section"]
                for c in p["choices"]:
                    assert ui[f"{key}.choice.{c}"] == str(p["choice_labels"].get(c, c)), (key, c)


def test_it_json_has_every_key_and_the_same_placeholders():
    import json
    import string

    en, it = (json.loads((ROOT / "i18n" / f"{lang}.json").read_text(encoding="utf-8")) for lang in ("en", "it"))
    fields = lambda t: sorted((n, s) for _, n, s, _ in string.Formatter().parse(t) if n is not None)  # noqa: E731
    for section in ("messages", "ui"):
        assert list(it[section]) == list(en[section]), section
    for code, text in en["messages"].items():
        assert fields(it["messages"][code]) == fields(text), code
