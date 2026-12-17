"""The page (frontend/, built into lamina/web/app) in a real browser against a real server: what a person does, from
the first visit to the files to cut, and what the page keeps for them (the project file, the library, the last
session), so a button that throws or a flow that stops halfway fails here instead of in someone's inbox.

    (cd frontend && npm ci && npm run build)
    uv run playwright install chromium
    LAMINA_UI=1 uv run pytest tests/ui -q

One server for the run; every test gets a tab of its own, with its own storage, in English, and fails on any uncaught
JavaScript error.
"""
import os
import pathlib
import re

import pytest

from serve import ROOT, serve_app

HERE = pathlib.Path(__file__).resolve().parent
# the status line once a slice is in: "312 parts on 4 sheets in 3.1 s"
READY = re.compile(r" on \d+ sheets? in [\d.]+ s$")


def pytest_collection_modifyitems(config, items):
    """Keeps these tests out of a plain `pytest tests` run: they need the built page and playwright's chromium."""
    if os.environ.get("LAMINA_UI"):
        return
    skip = pytest.mark.skip(reason="set LAMINA_UI=1 (needs the built page and playwright's chromium)")
    for item in items:
        if HERE in item.path.parents:
            item.add_marker(skip)


@pytest.fixture(scope="session")
def server():
    if not (ROOT / "lamina/web/app/index.html").is_file():
        pytest.fail("the page is not built: run `npm ci && npm run build` in frontend/")
    with serve_app() as url:
        yield url


@pytest.fixture(scope="session")
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        # WebGL without a GPU, for the 3D view, the guide's pictures and the library's previews
        b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        yield b
        b.close()


@pytest.fixture
def open_page(server, browser):
    """open_page(at="/", tour=False, init=""): the page at `at` (such as "/#folded/cow") in a fresh tab, `init` run
    before its scripts. The tour's offer is left out unless `tour`, as it would sit over what the test clicks."""
    pages = []

    def go(at="/", tour=False, init=""):
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        ctx.set_default_timeout(120_000)   # WebGL in software on a CI runner's two cores: a lit view takes its time
        ctx.add_init_script("localStorage.setItem('lang', 'en')" + ("" if tour else "; localStorage.setItem('lamina_tour_offered', '1')"))
        if init:
            ctx.add_init_script(init)
        pg = ctx.new_page()
        pg.errors = []
        pg.on("pageerror", lambda e: pg.errors.append(str(e)))
        pg.goto(server + at)
        pages.append(pg)
        return pg

    yield go
    for pg in pages:
        errors = pg.errors
        pg.context.close()
        assert not errors, errors


def status(pg):
    return pg.locator("[role=status][aria-busy]").first


def sliced(pg, before=""):
    """Waits for a slice to come in: the status line says how many parts on how many sheets, and not `before` (the
    line of the slice before, which a new slice replaces). Returns the line."""
    pg.wait_for_function("""before => {
        const s = document.querySelector('[role=status][aria-busy]')
        return s && s.getAttribute('aria-busy') === 'false' && / on \\d+ sheets? in [\\d.]+ s$/.test(s.innerText.trim()) && s.innerText.trim() !== before
    }""", arg=before, timeout=240_000)
    return status(pg).inner_text().strip()


@pytest.fixture
def bunny(open_page):
    """The page on its first visit, its start dialog dismissed: the bunny, stacked, sliced."""
    pg = open_page()
    pg.get_by_role("dialog").wait_for()
    pg.keyboard.press("Escape")
    sliced(pg)
    return pg
