"""What the page keeps for a person: the project file, the library and its revisions, the last session after a
reload, and a link that names an example."""
import json
import re

from serve import ROOT

from .conftest import sliced

UNSAVED = ".bg-amber-500"   # the project menu's dot: changes not in the library


def project_menu(pg):
    return pg.get_by_role("button", name="Project", exact=True)


def test_a_project_file_saves_and_opens_again(bunny, tmp_path):
    before = sliced(bunny)
    bunny.get_by_role("radio", name=re.compile("^Interlocked", re.I)).click()
    before = sliced(bunny, before)
    project_menu(bunny).click()
    with bunny.expect_download() as got:
        bunny.get_by_role("button", name="Save project (.lamina.json)").click()
    path = tmp_path / got.value.suggested_filename
    got.value.save_as(path)
    saved = json.loads(path.read_text(encoding="utf-8"))
    assert saved["mode"] == "interlocked" and saved["example"] == "bunny" and saved["version"] == 4, saved

    bunny.keyboard.press("Escape")
    bunny.get_by_role("radio", name=re.compile("^Stacked", re.I)).click()
    before = sliced(bunny, before)
    project_menu(bunny).click()
    bunny.locator("input[type=file][accept*='.json']").first.set_input_files(path)
    sliced(bunny, before)
    assert bunny.evaluate("location.hash") == "#interlocked"


def test_the_library_keeps_revisions_exports_and_imports_them(bunny, tmp_path):
    menu = project_menu(bunny)
    bunny.keyboard.press("Control+s")
    menu.click()
    bunny.get_by_role("button", name="+0.1 small change").click()
    menu.locator(UNSAVED).wait_for()   # v1.1 is not in the library yet
    bunny.get_by_role("button", name="Save to library").click()
    menu.locator(UNSAVED).wait_for(state="detached")
    bunny.keyboard.press("Escape")

    menu.click()
    bunny.get_by_role("button", name="Library…").click()
    library = bunny.get_by_role("dialog")
    library.get_by_role("button", name="2 revisions").click()
    with bunny.expect_download() as got:
        library.get_by_role("button", name="Export all", exact=True).click()
    zipped = tmp_path / got.value.suggested_filename
    got.value.save_as(zipped)

    library.locator("input[type=file][multiple]").set_input_files(zipped)   # every revision is there already
    bunny.get_by_role("switch").click()                                       # the same answer for the rest
    bunny.get_by_role("button", name=re.compile("^Keep both")).click()
    library.get_by_role("status").filter(has_text="Imported 2 files").wait_for()
    library.get_by_role("button", name="4 revisions").wait_for()


def test_a_reload_resumes_the_last_session(open_page):
    pg = open_page()
    pg.get_by_role("dialog").wait_for()
    pg.locator("input[type=file]").first.set_input_files(ROOT / "examples" / "cube.stl")
    before = sliced(pg)
    pg.get_by_role("radio", name=re.compile("^Interlocked", re.I)).click()
    sliced(pg, before)
    pg.reload()
    sliced(pg)
    assert pg.get_by_role("dialog").count() == 0, "the uploaded model came back from the server"
    assert pg.evaluate("location.hash") == "#interlocked"


def test_a_link_opens_its_example_with_its_technique(open_page):
    pg = open_page("/#folded/cow")
    sliced(pg)
    assert pg.get_by_role("dialog").count() == 0
    assert pg.evaluate("location.hash") == "#folded"
