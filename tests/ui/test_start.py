"""The first visit, start to the files to cut: the start dialog, an example, another technique, the export panel's
zip, the page in Italian and in the dark."""
import re
import zipfile

from .conftest import sliced


def test_first_visit_asks_for_a_model_and_an_example_slices(open_page):
    pg = open_page()
    dialog = pg.get_by_role("dialog")
    dialog.wait_for()
    dialog.get_by_role("button", name="Egg").click()
    line = sliced(pg)
    assert pg.get_by_role("dialog").count() == 0
    assert pg.evaluate("location.hash") == "#radial", "the egg opens radial, and the address keeps the technique"
    assert re.match(r"\d+ parts? on", line), line


def test_another_technique_slices_again(bunny):
    before = sliced(bunny)
    bunny.get_by_role("radio", name=re.compile("^Interlocked", re.I)).click()
    sliced(bunny, before)
    assert bunny.evaluate("location.hash") == "#interlocked"


def test_the_export_panel_downloads_the_cutting_files(bunny):
    bunny.get_by_role("button", name="Download SVG + DXF (.zip)").click()
    files = bunny.locator("a[href*='/export?']").first
    files.wait_for()
    with bunny.expect_download() as got:
        files.click()
    names = zipfile.ZipFile(got.value.path()).namelist()
    assert any(n.endswith(".svg") for n in names) and any(n.endswith(".dxf") for n in names), names


def test_italian_and_dark(bunny):
    bunny.get_by_role("combobox", name="Language").click()
    bunny.get_by_role("option", name="Italiano").click()
    bunny.get_by_role("button", name="Progetto", exact=True).wait_for()
    bunny.get_by_role("button", name="Tema").click()
    bunny.get_by_role("menuitemradio", name="Scuro").click()
    assert bunny.evaluate("document.documentElement.classList.contains('dark')")
    assert bunny.evaluate("localStorage.getItem('theme')") == "dark"
