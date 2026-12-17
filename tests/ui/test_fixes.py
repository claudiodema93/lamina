"""What the checks offer does what it says: the dowel the spread check proposes for a layer whose dowels are bunched
together lands at the spot its message names, through that layer, and the warning goes."""
import json
import math
import re

from .conftest import sliced


def plan_of(pg, server):
    """The plan of the slice in hand, as the server wrote it (the downloads read the same file)."""
    client = pg.evaluate("sessionStorage.client")
    job = pg.request.get(f"{server}/api/session?client={client}").json()["job"]
    return pg.request.get(f"{server}/jobs/{client}/{job}/plan.json").json()


def test_the_dowel_the_spread_check_offers_lands_where_it_says(open_page, server, tmp_path):
    # the horse stacked as its example used to open: 3 mm square dowels bunched by a 6 mm gap, aligned through the stack
    state = {"axis": "z", "size": [0, 300, 0], "connect": "dowel", "dowel_shape": "square", "placement": "aligned",
             "space": 6, "dowel_d": 3, "n_points": 2, "round": 3, "thicken": 1, "margin": 6}
    project = tmp_path / "horse.lamina.json"
    project.write_text(json.dumps({"version": 4, "name": "horse", "rev": "1.0", "mode": "stacked", "state": state, "example": "horse"}))
    pg = open_page()
    pg.get_by_role("dialog").locator("input[type=file]").set_input_files(project)
    line = sliced(pg)
    assert plan_of(pg, server)["params"]["dowels"] == []

    pg.get_by_role("button", name="Messages").click()
    offered = pg.get_by_role("dialog").locator("li", has_text="bunched together").filter(has=pg.get_by_role("button", name=re.compile("dowel at")))
    assert offered.count(), pg.get_by_role("dialog").inner_text()[:2000]
    msg = offered.first
    text = msg.inner_text()
    label = re.search(r"\b([XYZ]-\d+)\b", text).group(1)
    x, y = map(float, re.search(r"a dowel at \(([-\d.]+) mm, ([-\d.]+) mm\)", text).groups())
    msg.get_by_role("button", name=re.compile("dowel at")).first.click()
    sliced(pg, line)

    p = plan_of(pg, server)
    assert p["params"]["dowels"] == [[x, y]], p["params"]["dowels"]
    M = next(s for s in p["slices"] if s["label"] == label)["M"]
    wx, wy = M[0][0] * x + M[0][1] * y + M[0][3], M[1][0] * x + M[1][1] * y + M[1][3]
    assert any(math.hypot(a[0] - wx, a[1] - wy) < 0.1 and a[2] <= M[2][3] <= b[2] for a, b, *_ in p["rods"]), \
        f"no rod at ({x}, {y}) through {label}"
    assert not [w for s in p["slices"] if s["label"] == label for w in s["warnings"] if "bunched" in w]


def test_a_seam_is_chosen_on_a_sheet_and_given_back(open_page, server):
    """Folded panels: a click on an edge of a panel on the sheet makes it a seam (the sliced plan keeps it, the sheet
    marks it), and a click on it again gives it back."""
    pg = open_page("/#folded/fold_box")
    line = sliced(pg)
    assert plan_of(pg, server)["params"].get("seams", []) == []
    pg.get_by_role("button", name=re.compile("^Sheets")).click()
    pg.get_by_role("button", name="Open sheet 1 large").click()
    pg.get_by_role("button", name="Seams").click()
    sheet = pg.get_by_role("img", name=re.compile("^Sheet 1"))
    sheet.locator("line.cursor-pointer").first.click(force=True)
    line = sliced(pg, line)
    assert len(plan_of(pg, server)["params"]["seams"]) == 1
    pg.mouse.move(1, 1)                                   # off the edge: it shows as chosen, not as hovered
    chosen = sheet.locator("g:has(line[stroke='#56B4E9']) line.cursor-pointer")
    assert chosen.count() == 2, "a seam is cut on both panels it joins"
    chosen.first.click(force=True)
    sliced(pg, line)
    assert plan_of(pg, server)["params"]["seams"] == []
