"""What sits beside the slicing: the printable assembly guide, the lamp's light, the report a problem form, the tour
and what's new."""
import re
from urllib.parse import parse_qs, urlparse

from .conftest import sliced, status

# window.open noted instead of opened: the issue form and the mail program stay out of the test
NO_TABS = "window.__opened = []; window.open = u => { window.__opened.push(String(u)); return null }"


def test_the_assembly_guide_opens_a_card_for_every_step(bunny):
    bunny.get_by_role("button", name="Download SVG + DXF (.zip)").click()
    with bunny.context.expect_page() as tab:
        bunny.get_by_role("button", name=re.compile("^Assembly guide")).click()
    guide = tab.value
    guide.wait_for_url(lambda u: u.startswith("blob:"), timeout=120_000)
    guide.wait_for_load_state()
    assert guide.locator("img").count() > 1, "a 3D picture on every card"
    assert re.search(r"\d+ steps · \d+ A4 pages?", guide.locator("body").inner_text())


def test_the_light_lights_the_model_and_saves_a_picture(bunny):
    bunny.get_by_role("button", name="Light the model").click()
    bunny.get_by_role("button", name="Add a light").click()
    bunny.get_by_role("combobox", name="Like").last.click()
    bunny.get_by_role("option", name="GU10 spot, 36°").click()
    with bunny.expect_download() as got:
        bunny.get_by_role("button", name="Save the view as a picture (PNG)").click()
    assert got.value.suggested_filename.endswith(".png")
    assert bunny.get_by_role("button", name="Project", exact=True).locator(".bg-amber-500").count() == 1, \
        "the light is saved with the project"


def test_a_problem_report_carries_the_project(open_page):
    pg = open_page(init=NO_TABS)
    pg.get_by_role("dialog").wait_for()
    pg.keyboard.press("Escape")
    sliced(pg)
    pg.get_by_role("button", name="Help and feedback").click()
    pg.get_by_role("menuitem", name="Report a problem").click()
    pg.get_by_label("What went wrong").fill("part X-3 is cut through")
    with pg.expect_download() as got:
        pg.get_by_role("button", name="Open the GitHub issue form").click()
    assert got.value.suggested_filename == "bunny_v1.0.lamina.json"
    url = urlparse(pg.evaluate("window.__opened[0]"))
    form = parse_qs(url.query)   # the issue template's fields, prefilled
    assert url.netloc == "github.com" and form["what"] == ["part X-3 is cut through"], form
    assert "bunny_v1.0.lamina.json" in form["repro"][0] and form["technique"][0].startswith("Stacked"), form


def test_the_tour_walks_the_page(open_page):
    pg = open_page(tour=True)
    pg.get_by_role("dialog").wait_for()
    pg.keyboard.press("Escape")
    sliced(pg)
    pg.get_by_role("button", name="Show me around").click()
    tour = pg.get_by_role("dialog", name="Tour of the page")
    seen = []
    while tour.count():
        seen.append(tour.locator("h2").inner_text())
        pg.keyboard.press("ArrowRight")
    assert seen[0] == "The model" and seen[-1] == "Help" and len(seen) == 10, seen
    pg.get_by_role("button", name="Help and feedback").click()
    pg.get_by_role("menuitem", name="Tour of the page").click()
    tour.wait_for()
    pg.keyboard.press("Escape")
    tour.wait_for(state="detached")


def test_whats_new_shows_once_for_a_version_not_seen(open_page):
    pg = open_page(init="localStorage.getItem('slicer_seen_version') || localStorage.setItem('slicer_seen_version', JSON.stringify('0.0.1'))")
    news = pg.locator("[role=dialog]", has_text="What's new")   # beside the start dialog: Esc closes the one on top
    news.wait_for()
    for _ in range(5):
        if not pg.locator("[role=dialog]").count():
            break
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(500)
    assert news.count() == 0
    assert pg.evaluate("localStorage.getItem('slicer_seen_version')") != '"0.0.1"', "the version is marked seen"
    pg.reload()
    sliced(pg)                       # the last session comes back, without a dialog
    assert news.count() == 0, "seen once, not again"


def test_the_view_options_stay_between_visits(bunny):
    bunny.get_by_role("button", name="View", exact=True).click()
    bunny.get_by_role("switch", name="One colour").click()
    bunny.get_by_role("switch", name="Orthographic").click()
    bunny.keyboard.press("Escape")
    bunny.reload()
    sliced(bunny)
    bunny.get_by_role("button", name="View", exact=True).click()
    assert bunny.get_by_role("switch", name="One colour").get_attribute("aria-checked") == "true"
    assert bunny.get_by_role("switch", name="Orthographic").get_attribute("aria-checked") == "true"


def test_the_lights_are_steps_of_undo_and_slice_nothing(bunny):
    line = status(bunny).inner_text().strip()
    light = bunny.get_by_role("button", name="Light the model")
    light.click()
    bunny.wait_for_timeout(700)                          # a change of the lights is a step once it rests
    bunny.get_by_role("button", name="Add a light").click()
    bunny.get_by_role("switch", name="Light 2 on").wait_for()
    bunny.wait_for_timeout(700)
    bunny.locator("canvas").first.click(position={"x": 5, "y": 5}, button="middle")   # the keys go to the page, not a box
    bunny.keyboard.press("Control+z")
    bunny.get_by_role("switch", name="Light 2 on").wait_for(state="detached")
    bunny.keyboard.press("Control+z")
    bunny.wait_for_function("() => document.querySelector('[aria-label=\"Light the model\"]').getAttribute('aria-pressed') === 'false'")
    bunny.keyboard.press("Control+y")
    bunny.wait_for_function("() => document.querySelector('[aria-label=\"Light the model\"]').getAttribute('aria-pressed') === 'true'")
    assert status(bunny).inner_text().strip() == line, "no slice again"
