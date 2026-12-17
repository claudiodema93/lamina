"""The published site, end to end in a real browser: Pyodide loads, every technique slices, an upload slices, a cut
file downloads, no uncaught error. This is what gates the deploy in .github/workflows/pages.yml. Locally:

    python deploy/build_site.py
    uv run playwright install chromium
    LAMINA_E2E=1 uv run pytest tests/test_e2e_site.py -q
"""
import functools
import http.server
import io
import json
import os
import pathlib
import re
import threading
import urllib.parse
import zipfile

import pytest

ROOT = pathlib.Path(__file__).resolve().parent.parent
# The issue form prefills a dropdown by matching an option's text, so a technique the app names has to be one of
# them — read off the template itself, since a rename on either side is exactly what would break the prefill.
TEMPLATE_TECHNIQUES = re.findall(r"^ +- (\S.*)$", (ROOT / ".github/ISSUE_TEMPLATE/bug_report.yml")
                                 .read_text(encoding="utf-8").split("options:")[1].split("validations:")[0], re.M)
pytestmark = pytest.mark.skipif(not os.environ.get("LAMINA_E2E"), reason="set LAMINA_E2E=1 (needs _site/ and playwright's chromium)")


@pytest.fixture(scope="module")
def site():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "_site"))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_port}"
    srv.shutdown()


# the status line once a slice is in ("312 parts on 4 sheets in 3.1 s"), and not `before`, the slice it replaces
READY = r"""before => {
    const s = document.querySelector('[role=status][aria-busy]')
    return s && s.getAttribute('aria-busy') === 'false' && / on \d+ sheets? in [\d.]+ s$/.test(s.innerText.trim()) && s.innerText.trim() !== before
}"""
# window.open noted instead of opened: the issue form and the mail program stay out of the test
NO_TABS = "localStorage.setItem('lang', 'en'); localStorage.setItem('lamina_tour_offered', '1'); window.__opened = []; window.open = u => { window.__opened.push(String(u)); return null }"


def open_app(p, site):
    page = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]).new_page(
        viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.add_init_script(NO_TABS)
    page.goto(site + "/app/")
    page.get_by_role("dialog").wait_for()
    page.keyboard.press("Escape")                       # the start dialog: no model picked opens the bunny
    return page


def sliced(page, before=""):
    page.wait_for_function(READY, arg=before, timeout=300_000)
    return page.locator("[role=status][aria-busy]").first.inner_text().strip()


@pytest.mark.timeout(1200)                                   # the Python runtime downloads and every technique slices in Pyodide: minutes, not the suite's 180 s
def test_the_site_slices_in_the_browser(site, tmp_path):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        page = open_app(p, site)
        line = sliced(page)                                  # the runtime download happens here
        assert page.evaluate("location.hash") == "#stacked", "the bunny opens stacked"
        # the examples' pictures, served from the site like the rest of the page
        assert page.request.get(site + "/app/static/examples/blob.webp").status == 200
        assert page.request.get(site + "/app/changelog.md").status == 200

        # every technique slices, the buttons named as the browser build's api/modes names them
        techniques = page.get_by_role("group", name="Technique").first.get_by_role("radio")
        for i in range(techniques.count()):
            if techniques.nth(i).get_attribute("aria-checked") != "true":
                techniques.nth(i).click()
                line = sliced(page, line)

        # an upload slices, and the export panel's files come down; the DXF and PDF writers load with the first
        # export, not with Python: each still writes its file
        page.get_by_role("button", name="Change…", exact=True).click()
        page.get_by_role("dialog").locator("input[type=file]").set_input_files(ROOT / "examples" / "pear.stl")
        line = sliced(page, line)
        page.get_by_role("button", name="Download SVG + DXF (.zip)").click()
        files = page.locator("a[href*='/export?']").first
        with page.expect_download() as dl:
            files.click()
        assert dl.value.suggested_filename.endswith(".zip")
        href = files.get_attribute("href")
        for fmt, magic in (("dxf", b"SECTION"), ("pdf", b"%PDF")):
            raw = page.evaluate("async u => Array.from(new Uint8Array(await (await fetch(u)).arrayBuffer()))", href.replace("fmt=svg,dxf", f"fmt={fmt}"))
            zf = zipfile.ZipFile(io.BytesIO(bytes(raw)))
            made = zf.read(next(n for n in zf.namelist() if n.endswith("." + fmt)))
            assert magic in made[:64] and len(made) > 1000, (fmt, made[:64])
        page.keyboard.press("Escape")

        # A bug report: what the reporter typed, the file to attach, and a technique the issue form's dropdown has
        page.get_by_role("button", name="Help and feedback").click()
        page.get_by_role("menuitem", name="Report a problem").click()
        said = "part X-3 has a slot cut through the outline"
        page.get_by_label("What went wrong").fill(said)
        with page.expect_download() as report_dl:
            page.get_by_role("button", name="Open the GitHub issue form").click()
        assert report_dl.value.suggested_filename == "pear_v1.0.lamina.json"
        carried = json.loads(pathlib.Path(report_dl.value.path()).read_text(encoding="utf-8"))
        assert carried["model"]["name"] == "pear.stl", "ticked, the project file holds the uploaded mesh"
        issue = urllib.parse.urlsplit(page.evaluate("window.__opened[0]"))
        iq = urllib.parse.parse_qs(issue.query)
        assert iq["template"] == ["bug_report.yml"] and iq["what"] == [said], iq
        assert iq["technique"][0] in TEMPLATE_TECHNIQUES, iq["technique"]      # must match an option of the dropdown
        assert len(urllib.parse.urlunsplit(issue)) < 8000                      # GitHub refuses more
        page.keyboard.press("Escape")

        # A project file is somebody else's text: markup in it must land as text, not run.
        bad = '<img src=x onerror="window.__pwned=1">'
        evil = tmp_path / "evil.lamina.json"
        evil.write_text(json.dumps({"version": 4, "name": bad, "mode": "interlocked", "state": {"project": bad}, "example": "egg"}), encoding="utf-8")
        page.get_by_role("button", name="Project", exact=True).click()
        page.locator("input[type=file][accept*='.json']").first.set_input_files(evil)
        sliced(page, line)
        assert page.evaluate("window.__pwned") is None

        # the landing page's gallery is gallery.json, one card per entry
        errors = page.errors
        page.goto(site + "/")
        n = len(json.loads((ROOT / "docs" / "gallery.json").read_text(encoding="utf-8")))
        page.wait_for_function(f"() => document.querySelectorAll('#gallery figure').length === {n}")
        assert not errors, errors


@pytest.mark.timeout(600)
def test_a_download_that_fails_says_so_and_saves_nothing(site):
    """Bug 082: an export the worker could not make came down as a file, export.json, holding the traceback. Now the
    page says the download failed and why (the error's first line), and nothing is saved. The failure here is a query
    the endpoint cannot read: it raises out of the export request, and the worker answers 500 with the traceback."""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        page = open_app(p, site)
        saved = []
        page.on("download", lambda d: saved.append(d))
        sliced(page)
        page.get_by_role("button", name="Download SVG + DXF (.zip)").click()
        link = page.locator("a[href*='/export?']").first
        href = re.sub(r"labels=\d", "labels=x", link.get_attribute("href"))
        link.evaluate("(a, h) => a.setAttribute('href', h)", href)
        link.click()
        said = "ValueError: invalid literal for int() with base 10: 'x'"
        page.get_by_text(f"Download failed: {said}").wait_for(timeout=120_000)
        page.wait_for_timeout(500)
        assert not saved, [d.suggested_filename for d in saved]   # before the fix: ['export.json']
        # the answer names the error first, the traceback after it: a copy cut short still says what failed
        detail = page.evaluate("async u => (await (await fetch(u)).json()).detail", href)
        assert detail.startswith(said + "\n\n") and "Traceback" in detail, detail[:300]


def test_every_guide_link_lands_where_it_says():
    """Each guide (docs/<slug>/index.html) in the built _site: every href, src and poster is a file there, every
    #anchor is an id on its page, and every link into the app names a real technique: the app opens on it, so a
    guide's link opens the technique the guide is about (tests/ui/test_project.py checks the opening)."""
    from lamina.core.modes import load_all
    techniques, site = set(load_all()), ROOT / "_site"
    guides = sorted(p.parent.name for p in (ROOT / "docs").glob("*/index.html"))
    assert len(guides) >= 6, guides
    bad = []
    for g in guides:
        page = site / g / "index.html"
        for ref in re.findall(r'(?:href|src|poster)="([^"]+)"', page.read_text(encoding="utf-8")):
            if re.match(r"[a-z]+:", ref):                    # https:, mailto: — another site's, not this build's
                continue
            path, _, frag = ref.partition("#")
            target = (page.parent / path).resolve() if path else page
            if target.is_dir():
                target /= "index.html"
            if not target.is_file():
                bad.append(f"{g}: {ref} is not in _site")
            elif target == site / "app" / "index.html":
                tech, _, example = frag.partition("/")       # #stacked, or #stacked/horse_statue: its example too
                if tech not in techniques:
                    bad.append(f"{g}: {ref} opens the app on no technique of {sorted(techniques)}")
                if example and not (ROOT / "examples" / f"{example}.stl").is_file():
                    bad.append(f"{g}: {ref} names no example in examples/")
            elif frag and f'id="{frag}"' not in target.read_text(encoding="utf-8"):
                bad.append(f"{g}: {ref} has no id=\"{frag}\" there")
    assert not bad, "\n".join(bad)
