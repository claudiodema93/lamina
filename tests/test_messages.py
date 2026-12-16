"""The sentences' codes (lamina/core/messages.py): every code the code says is in the catalogue and every one in the
catalogue is said somewhere, and a sentence comes back word for word from its code and params alone — what a page
translating it has to go on."""
import json
import pathlib
import re

import pytest

from lamina.core.messages import MESSAGES, SEP, coded, collect, say
from lamina.core.plan import build

ROOT = pathlib.Path(__file__).resolve().parent.parent


def render(c) -> str:
    """The English sentence from {code, params}, as a page would make its own: a param that is a sentence, said first."""
    one = lambda v: render(v) if isinstance(v, dict) and "code" in v else v
    return MESSAGES[c["code"]].format(**{k: SEP[k.rsplit("_", 1)[-1]].join(map(one, v)) if isinstance(v, list) else one(v) for k, v in c["params"].items()})


def test_every_code_said_is_in_the_catalogue_and_every_one_there_is_said():
    src = "".join(f.read_text(encoding="utf-8") for f in (ROOT / "lamina").rglob("*.py") if f.name != "messages.py")
    said = set(re.findall(r"""\bsay\(\s*["']([a-z0-9_]+)["']""", src))
    assert said <= MESSAGES.keys(), said - MESSAGES.keys()
    named = {c for c in MESSAGES if re.search(rf"""["']{c}["']""", src)}    # said through a variable (`code = …`) too
    assert named == MESSAGES.keys(), MESSAGES.keys() - named


def test_a_sentence_is_its_code_and_params():
    s = say("too_thin", "size", tag=say("region", n=2), small_mm=1.234, min_mm=3, remedy=say("remedy_thicken_or_delete"))
    assert s == "region 2 too thin (1.2 mm < 3 mm) — it would break: thicken / round the model, use thicker material, or delete it"
    assert s.kind == "size" and coded(s)["params"]["tag"] == {"code": "region", "params": {"n": 2}}
    assert render(json.loads(json.dumps(coded(s)))) == s
    assert coded("a sentence with no code yet") is None
    s = say("graze_moved", moved_list=[say("smoothed", moved="x"), "y"])     # a list param: each sentence coded, said with "; "
    assert s.endswith("smoothing: x; y") and render(json.loads(json.dumps(coded(s)))) == s


@pytest.mark.parametrize("example, mode, params", [
    ("bunny", "stacked", {"count": 8, "space": 6, "min_feature": 4, "min_part": 30, "autofix": "off"}),
    ("torus", "interlocked", {"x_count": 3, "y_count": 3, "min_feature": 6, "autofix": "off"}),
    ("cow", "radial", {"autofix": "off"}),
])
def test_what_a_plan_says_comes_back_from_its_codes(tmp_path, example, mode, params):
    plan = build(ROOT / "examples" / f"{example}.stl", mode, params, tmp_path / "plan")
    said = collect(plan)
    shown = [*plan["errors"], *plan["warnings"], *(m for s in plan["slices"] for m in (*s["errors"], *s["warnings"]))]
    assert any(getattr(m, "code", "") for m in shown), "no coded sentence to check: pick settings that make some"
    for m in shown:
        if getattr(m, "code", ""):
            assert render(json.loads(json.dumps(said[m]))) == m
