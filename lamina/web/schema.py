"""What the API answers, as Pydantic models: they make the OpenAPI document (openapi.json, scripts/openapi.py) that
the page's client is written against. The endpoints still return plain dicts, which the browser build (browser.py)
serializes as they are, so both ways of running answer the same.

A model lets a field it does not name through (extra="allow"): FastAPI would otherwise drop it on the server only,
and the page would lose it without a word. tests/test_api_schema.py holds the models to what the endpoints return,
both ways, and fails on a field a model does not name, so the document cannot fall behind the code unnoticed."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict


class Model(BaseModel):
    model_config = ConfigDict(extra="allow")


class ApiError(Model):
    """Every error the API answers (4xx, 5xx): one line, what went wrong."""
    detail: str


class Param(Model):
    """One setting of a technique: the form draws a field from it (frontend/src/components/ParamField.tsx)."""
    name: str
    type: str                     # number | int | bool | choice | text | vec2 | vec3 | points | … (lamina/core/modes)
    default: Any
    help: str
    min: float | None
    max: float | None
    step: float | None
    choices: list[Any]
    advanced: bool                # shown only on "all", or when not at its default
    group: str                    # the tab: model | technique | sheet | fit | checks | slices
    unit: str                     # "mm" (shown in the chosen unit), "deg" or ""
    show_if: list[Any] | None     # [other setting, value or values]: shown only when it matches
    label: str
    section: str                  # "Title — the line under it": a heading where it changes
    choice_labels: dict[str, str]


class Mode(Model):
    """A technique and its settings; `common` are the settings every technique has, less those it hides."""
    name: str
    title: str
    description: str
    legend: str
    params: list[Param]
    common: list[Param]


class LibraryInfo(Model):
    name: str
    problem: str                  # what is wrong with the folder, "" when nothing


class Project(Model):
    version: int                  # the project file layout this server writes
    library: LibraryInfo | None = None   # only with LAMINA_LIBRARY set


class Preset(Model):
    """What an example opens with."""
    mode: str
    params: dict[str, Any]


class Empty(Model):
    """Nothing yet: no slice, no stage, nothing to print."""


class Session(Model):
    """What the client sliced last."""
    mode: str
    params: dict[str, Any]
    job: str
    example: str
    memo: dict[str, Any]
    alive: bool                   # its model is still on the server


class Progress(Model):
    """The stage the client's slice is in, read twice a second while it runs."""
    progress: str
    frac: float
    model: str | None = None      # the preview mesh, once written
    parts: str | None = None      # the parts before nesting, once written


class Measure(Model):
    cut: float                    # mm
    score: float
    engrave: float
    pierces: int


class Estimate(Model):
    total: Measure
    sheets: list[Measure]


class Said(Model):
    """A sentence as a code and its values, to say in the page's language. A value that is a sentence of its own (a
    remedy, "region 2") is a Said too. Lengths are in mm, named *_mm."""
    code: str
    params: dict[str, Any]


class SliceResult(Model):
    job: str
    plan: dict[str, Any]          # shortcut: the plan untyped; type it field by field when the page's client needs it
    sheets: list[str]             # one SVG per sheet
    model: str                    # the processed mesh (STL) the 3D view loads
    took: float                   # seconds
    estimate: Estimate
    messages: dict[str, Said]     # the plan's sentences that have a code, by their English text (lamina/core/messages.py)


class LibraryFile(Model):
    file: str
    size: int
    mtime: int                    # ms


class Library(Model):
    name: str
    problem: str
    files: list[LibraryFile]


class Stamp(Model):
    """The file as written: what a later write or remove compares against."""
    size: int
    mtime: int


class Removed(Model):
    removed: bool


class Source(Model):
    """The uploaded model, for project files that embed it."""
    name: str
    b64: str


class Contents(Model):
    """What the print files hold, for the Export tab's buttons."""
    print_set: list[str] | None = None
    fit_standoffs: int | None = None
