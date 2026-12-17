"""The API's models (lamina/web/schema.py) against what the endpoints really answer, on the server and in the browser
build, and openapi.json against the models. A field an answer carries and its model does not name fails here: the
models let such a field through so the page never loses it, which is exactly why nothing else would notice."""
import json
import pathlib
import sys

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, TypeAdapter

from lamina.web import app as webapp, browser
from lamina.web import schema as S

ROOT = pathlib.Path(__file__).resolve().parent.parent
MINE = "1" * 32
PARAMS = '{"distribution":"count","count":3,"autofix":"off"}'


def unnamed(x, at="") -> list[str]:
    """The fields of a validated answer that no model names, by where they are."""
    if isinstance(x, BaseModel):
        return [f"{at}.{k}" for k in x.model_extra or {}] + [p for k in type(x).model_fields for p in unnamed(getattr(x, k), f"{at}.{k}")]
    if isinstance(x, list):
        return [p for i, v in enumerate(x) for p in unnamed(v, f"{at}[{i}]")]
    if isinstance(x, dict):
        return [p for k, v in x.items() for p in unnamed(v, f"{at}.{k}")]
    return []


def holds(annotation, answer) -> None:
    value = TypeAdapter(annotation).validate_python(answer)
    assert not unnamed(value), f"fields {annotation} does not name: {unnamed(value)}"


@pytest.fixture
def server(jobs):
    return TestClient(webapp.app)


def via_browser(method, path, query="", form=None):
    status, headers, body = browser.handle(method, path, query, form)
    assert status == 200, body
    return json.loads(body)


def test_the_simple_answers_hold_their_models_both_ways(server):
    for path, model in [("api/modes", list[S.Mode]), ("api/project", S.Project), ("api/presets", dict[str, S.Preset])]:
        on_server = server.get("/" + path).json()
        holds(model, on_server)
        assert via_browser("GET", path) == on_server, path
    holds(list[str], server.get("/api/examples").json())
    holds(S.Session | S.Empty, server.get("/api/session", params={"client": MINE}).json())      # nothing yet


def test_a_slice_and_what_follows_it_hold_their_models_both_ways(server):
    for how in ("server", "browser"):
        if how == "server":
            out = server.post("/api/slice", data={"client": MINE, "mode": "stacked", "params": PARAMS, "example": "cube"}).json()
            session = server.get("/api/session", params={"client": MINE}).json()
            contents = server.get(f"/api/job/{MINE}/{out['job']}/contents").json()
        else:
            out = via_browser("POST", "api/slice", form=[["client", MINE], ["mode", "stacked"], ["params", PARAMS], ["example", "cube"]])
            session = via_browser("GET", "api/session", f"client={MINE}")
            contents = via_browser("GET", f"api/job/{MINE}/{out['job']}/contents")
        holds(S.SliceResult, out)
        holds(S.Session, session)
        holds(S.Contents, contents)
    holds(S.Empty, server.delete("/api/session", params={"client": MINE}).json())


def test_a_stage_holds_its_model(server, jobs):
    """What a running slice reports, written the way the build writes it (_report)."""
    (jobs / MINE).mkdir()
    webapp._building.file, webapp._building.model, webapp._building.parts = jobs / MINE / "progress.json", "/jobs/x/model.stl", None
    try:
        webapp._report("sectioning 3 / 9", 0.3)
    finally:
        webapp._building.file = None
    holds(S.Progress, server.get("/api/progress", params={"client": MINE}).json())


def test_an_error_holds_its_model(server):
    holds(S.ApiError, server.post("/api/slice", data={"client": MINE, "mode": "no such", "example": "cube"}).json())
    holds(S.ApiError, server.get("/api/session").json())                                         # unreadable: 422


def test_openapi_json_is_what_the_app_says():
    sys.path.insert(0, str(ROOT / "scripts"))
    import openapi
    assert (ROOT / "openapi.json").read_text(encoding="utf-8") == openapi.document(), "run: uv run python scripts/openapi.py"
