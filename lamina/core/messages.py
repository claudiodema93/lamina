"""Every sentence Lamina says to the user, by code: the English text is made from these templates, and the page's
translations are keyed by the same codes, with the same placeholders.

say(code, **params) gives an Issue (lamina.core.model): a str holding the English sentence, so the plan, the page,
the cut files' README and every test read it as before, which also carries `code` and `params` for a page that
translates it (the slice's `messages`, collect below). A param that is itself a said sentence (a remedy, "region 2")
is a message of its own, translated on its own; a param named `*_list` is a list of them, said one after another
with "; " (`*_items`: with ", "). Lengths are in mm and named `*_mm`, so a page shows them in its unit.

A template keeps the sentence exactly as it was written before it had a code: the page still finds a sentence's
one-click fixes by its text, and the tests read the texts."""
from __future__ import annotations

from lamina.core.model import Issue

MESSAGES: dict[str, str] = {
    # ---- which part of a part (lamina/core/checks.py)
    "the_part": "part",
    "region": "region {n}",
    "the_material": "the material",

    # ---- what a part is (lamina/core/checks.py)
    "plane_empty": "empty — plane does not hit material",
    "slots_cut_apart": "slots cut the part into {regions} loose regions (was {before}) — move this slice a little (offset), "
                       "lower the notch ratio, use fewer crossing slices, or make the connection holes smaller",
    "holes_cut_apart": "holes cut the part into {regions} loose regions (was {before}) — move this slice a little (offset), "
                       "lower the notch ratio, use fewer crossing slices, or make the connection holes smaller",
    "too_small": "{tag} too small ({small_mm:.1f}×{large_mm:.1f} mm < {min_mm} mm) — {remedy}",
    "too_thin": "{tag} too thin ({small_mm:.1f} mm < {min_mm} mm) — it would break: {remedy}",
    "thin_spots": "{tag} has {count} thin spot(s) — a tip or sliver thinner than the material can take for {length_mm:.0f} mm, "
                  "which would break off: {remedy}",
    "thin_everywhere": "{tag} thinner than {min_mm} mm everywhere — it would break: {remedy}",
    "bridge": "{tag} has a bridge thinner than {min_mm} mm (splits into {pieces} pieces when eroded) — fragile: thicken / "
              "round the model, move the slice (offset), or accept and handle with care",
    "floats": "{tag} floats — no slot or dowel holds it: add a crossing slice through it, move this slice, or delete it",
    "floats_gap": "{tag} floats — nothing holds it across the gap: add a connection point inside it (alt-click), use {smaller}",
    "floats_gap_closable": "{tag} floats — nothing holds it across the gap: add a connection point inside it (alt-click), "
                           "use {smaller}, or set the gap to 0 and glue it",
    "island": "{tag} is a separate island — glued to its neighbours only, with no dowel / peg through it and nothing that "
              "shows where it goes: engrave the next layer outline, or add a connection point inside it",
    "no_crossing": "no crossing slice — this slice touches nothing: add a slice of the other family through it, move it "
                   "toward the centre, or delete it",
    "hole_wall": "a hole sits closer than {min_mm} mm to the outline (thin wall may tear) — move the connection point "
                 "inward, use a smaller dowel, or accept",
    "thin_fingers": "{count} finger(s) between slots are thinner than {material} can take ({width_mm:.1f} mm < {need}) and "
                    "may break when the crossing slices go in: put the crossing slices farther apart (fewer of them, or a "
                    "bigger gap), or use thinner material",
    "need_share": "{need_mm:g} mm, {share:g} × the {sheet_mm:g} mm sheet",
    "need_sheet": "{need_mm:g} mm = the sheet's thickness",
    "slots_overlap": "two slots / holes overlap each other (the connection is weakened) — fewer connection points, move "
                     "the slice (offset), change the angle, or delete one slice",
    "bunched_add": "{tag} ({area_cm2:.0f} cm², {across_mm:.0f} mm across) is held by {count} dowels bunched together — its "
                   "far edge can shift {leverage:.1f}× the play in their holes. It needs one more, nearer its edge: a dowel "
                   "at ({x_mm:.1f} mm, {y_mm:.1f} mm) brings that to {better:.1f}× {how}",
    "bunched_no_room": "{tag} ({area_cm2:.0f} cm², {across_mm:.0f} mm across) is held by {count} dowels bunched together — "
                       "its far edge can shift {leverage:.1f}× the play in their holes, and no dowel fits farther out: its "
                       "wall is about {wall_mm:.0f} mm, a {dowel_mm:g} mm dowel needs {need_mm:.0f} mm with its walls — a "
                       "thicker wall (less hollow, or thicken the model), or accept it and line this layer up by eye",
    # ---- how two parts meet (lamina/core/checks.py)
    "slot_too_flat": "crosses {other} at {angle_deg:.0f}°: its slot for it is {slot_mm:.1f} mm wide for the {sheet_mm:g} mm "
                     "sheet and too flat to slot — turn one of them back toward square (tilt / roll), or delete one",
    "slot_loose": "crosses {other} at {angle_deg:.0f}°: its slot for it is {slot_mm:.1f} mm wide for the {sheet_mm:g} mm "
                  "sheet and holds it loosely — turn one of them back toward square (tilt / roll), or delete one",
    "slot_opens_away": "{part} cannot be put in: it goes in after {other}, but the slot in {other} opens away from where "
                       "{part} comes from — the slices that go in first need their slots open toward the ones that come "
                       "after them",
    "slot_blocked": "{part} cannot slide into its slot: {other}'s material is in its path ({blocked_mm:.0f} mm of it, "
                    "{material} lets {give_mm:g} mm through) — the crossing line meets {other} twice (a hollow or concave "
                    "section): move {part} (offset), lower the notch ratio, or delete {part}",
    "collide": "crosses {other} inside the model and nothing joins them (they collide) — reduce the tilt / offset, move "
               "one, or delete one",
    "not_connected": "is not connected to the main assembly (separate group: {group}) — nothing joins it to the rest: add "
                     "crossing slices / connection points through it, or delete it",
    "not_connected_region": "region {n} is not connected to the main assembly (separate group: {group}) — nothing joins it "
                            "to the rest: add crossing slices / connection points through it, or delete it",

    # ---- the plan as a whole (lamina/core/plan.py)
    "plane_misses": "plane does not hit material — dropped",
    "cuts_remove_all": "slots/holes remove all material — dropped",
    "parts_too_close": "{count} pair(s) of parts lie closer on the sheet than the {tool_mm:g} mm bit (closest: {a} and {b}, "
                       "{d_mm:.2f} mm): the bit that cuts round one cuts into the other. Set the gap between parts to {gap_mm:g} mm, "
                       "twice the bit, as the router machines do",
    "labels_crowded": "no free spot beside {count} part(s) for their labels ({parts}): they sit on the part, overrunning it where "
                      "it is small — a smaller font, a bigger gap or sheet, or `label_model` off gives them room",
    "low_coverage": "model coverage {coverage:.0%}: parts of the model have no geometry — more slices (count / spacing), a "
                    "different axis, or round/thicken thin features",
    "autofix_crossings": "auto-fix: added crossing slices ({count}) so every region is held",
    "trimmed_thin": "{count} thin spot(s) trimmed off the parts (trim_thin): a tip or sliver too thin for too long, which would "
                    "have broken off — the part ends blunt there, a little short of the model",
    "gave_way": "{count} part(s) cut where a crossing slice meets them near the surface with no slot between them (its sheet "
                "came out of the one that loses less): {cuts}",
    "shaved": "{count} sliver(s) thinner than {min_mm:g} mm everywhere left out: shavings a slot cuts off its own part, and "
              "specks under {part_mm:g} mm where a slice only grazes the surface — too small to cut or handle",
    "part_over_sheet": "{part} does not fit the sheet ({large_mm:.0f}×{small_mm:.0f} mm on {sheet_w_mm:g}×{sheet_h_mm:g} mm) — {remedy}",
    "over_folded": "split cannot cut a folded panel: use a smaller facet size or a bigger sheet",
    "over_split_off": "enable split or use a bigger sheet",
    "over_split_on": "even split cannot cut it small enough: use a bigger sheet or a smaller model",
    "parts_over_sheet": "{count} part(s) are bigger than the {sheet_w_mm:g} × {sheet_h_mm:g} mm sheet: set `size` to about {size} "
                        "mm ({scale:.0%} of this model), use a bigger sheet, or turn on `one_sheet`",
    "parts_over_sheet_one": "{count} part(s) are bigger than the {sheet_w_mm:g} × {sheet_h_mm:g} mm sheet: set `size` to about "
                            "{size} mm ({scale:.0%} of this model), or use a bigger sheet",
    "past_the_edge": "{part} is laid past the edge of sheet {sheet} (to {x_mm:.0f} × {y_mm:.0f} mm on {w_mm:g} × {h_mm:g}), "
                     "though it fits the sheet turned: the cut file would run off the sheet. Please report it; a slightly "
                     "bigger sheet or another face size lays it out again",
    # ---- the model as it was read (lamina/core/mesh.py, remesh.py, vector.py)
    "model_tiny": "the model is only {across_mm:.3g} mm across — saved in metres or centimetres? Set size to its real size "
                  "in mm (100 mm cube: size 100)",
    "mesh_mended": "mesh was not watertight: mended (vertices merged, duplicate faces dropped, holes filled) and sliced as modelled",
    "open_surface": "open surface (not a closed solid): panelled as it is — its boundary edges stay open and carry no joints, "
                    "and a hole in the surface stays a hole",
    "mesh_remeshed": "mesh is not watertight and could not be mended — remeshed on a fine grid and smoothed (set shrinkwrap to "
                     "choose the resolution)",
    "remeshed": "modify form: remeshed at {pitch_mm:.2f} mm ({faces} faces) — detail finer than about {pitch_mm:.1f} mm is "
                "lost; every modify form value at 0 keeps the model as drawn",
    "remeshed_fine": "modify form: remeshed at {pitch_mm:.2f} mm ({faces} faces) — detail finer than about {pitch_mm:.1f} mm "
                     "is lost",
    "surface_moved": "the surface moved up to {max_mm:g} mm; 95% of it within {p95_mm:g} mm",
    "and_moved": "{said}; {moved}",
    "smoothed": "smoothing: {moved}",
    "svg_open_lines": "{count} open line(s) ignored: only closed outlines are used",
    "svg_text": "text ignored",
    "svg_image": "{count} image ignored",
    "svg_outside": "{count} closed outline(s) outside the plate ignored",
    "svg_nested": "{count} closed outline(s) inside a hole ignored",
    # ---- parts that meet (lamina/core/notch.py) and rings cut into pieces (lamina/core/ringcut.py)
    "sheets_overlap": "meets {other} near the surface with no slot between them: their sheets overlap ({vol:.1f} mm³), and "
                      "{area:.0f} mm² would have to come off one of them — move one (offset) or delete one",
    "ring_many": "a ring {round_mm:.0f} mm round would be cut into {count} pieces: use a bigger sheet, a smaller model, or "
                 "fewer, larger parts",
    "ring_many_limit": "a ring {round_mm:.0f} mm round would be cut into {count} pieces: use a bigger sheet or a longer "
                       "`max_length`, a smaller model, or fewer, larger parts",
    # ---- how many slices, and the curve that spaces them (lamina/core/modes/__init__.py)
    "too_many_slices": "{count} slices of {t_mm:g} mm along {room_mm:.0f} mm of model — more than the {most} that can be cut. A "
                       "model this big is usually a units slip (lifesize, or saved in centimetres): set `size` to the real size, "
                       "or use thicker material, more space, or `count`",
    "curve_too_many": "the spacing curve lays {most} slices along {length_mm:.0f} mm of model and does not reach its end — more "
                      "than can be cut. A model this big is usually a units slip (lifesize, or saved in centimetres): set `size` "
                      "to the real size, or raise the curve's spacing",
    "curve_scaled": "spacing curve ({param}): the count and the drawn spacings disagree — the curve is scaled {k:.2f}× to fit "
                    "{count}; change the count or the curve",
    "fix_scale_stack": "scale the model to {scale:.0%} ({want_mm:.0f} mm along the stack: {most} layers)",
    # ---- a part split to fit the sheet (lamina/core/split.py)
    "sheets_long": "{w_mm:.0f}×{h_mm:.0f} mm is {count} sheets long: use a bigger sheet or `one_sheet`, a smaller model, or a "
                   "technique with smaller parts",
    "no_split_whole": "no split position across {axis} keeps the pieces whole: every one leaves a loose region held by nothing "
                      "— a bigger sheet, `one_sheet`, a smaller model, or fewer crossing slices",
    "no_tab_fits": "no puzzle tab fits along the split at {at_mm:.0f} mm (an opening is in the way): glue that joint, or move "
                   "the split with a different sheet size",
    "no_mark_fits": "no joint mark fits along the split at {at_mm:.0f} mm (an opening is in the way): mark that joint by hand, "
                    "or move the split with a different sheet size",
    "split_into": "split into {count} pieces ({w_mm:.0f}×{h_mm:.0f} mm does not fit the sheet)",
    "tabs_wider": "its puzzle tabs are {wide_mm:.1f} mm wide, not {tab_mm:g}: the {bit_mm:g} mm bit cannot cut a socket neck "
                  "narrower than itself",
    "fix_split": "split oversize parts",
    "fix_scale": "scale the model to {scale:.0%} ({size} mm)",
    "fix_one_sheet": "one long sheet (cut the strip apart at the machine)",

    # ---- stacked layers (lamina/core/modes/stacked.py, connectors.py)
    "floats_space": "space = {gap_mm:g} mm between slices but no connectors — the slices would float: set connect to tab "
                    "(spacers) or dowel, or set space to 0",
    "floats_apart": "up to {gap_mm:g} mm between slices but no connectors — the slices would float: set connect to tab "
                    "(spacers) or dowel",
    "many_hole_numbers": "{count} hole numbers to engrave: switch hole marks to tick to cut engraving time by about "
                         "{share:.0%} (a short line beside each hole whose dowel goes up, in place of its number)",
    "fix_tick": "hole marks: tick",
    "ring_stuck": "{count} piece(s) longer than `max_length` or too big for the sheet found no clean place to be cut (holes "
                  "or slots close together all along): cut by hand, or move the dowels",
    "ring_plain_cuts": "{count} of its {made} cut(s) have no room for a puzzle tab (a narrow wall): glue those",
    "rings_loose": "ring slices: {parts} touch(es) no neighbour — each sits inside the hole of the ring next to it: {what}",
    "rings_caps": "turn on `solid ends`, or a narrower wall",
    "rings_wall": "a narrower wall, or fewer slices",
    "overlap_curve": "spacing curve: {count} pair(s) of slices overlap — {a} and {b} are {apart_mm:.1f} mm apart, less than "
                     "the material: raise the curve there or `spacing from`, use fewer slices, or thinner material",
    "overlap_shift": "shift: {count} pair(s) of slices overlap — {a} and {b} are {apart_mm:.1f} mm apart, less than the "
                     "material: use fewer slices, thinner material, or a smaller shift",
    "shift_capped": "{most} slices from the shifted start and the model not covered: capped — use thicker material, more "
                    "space, or `count`",
    "shift_left_out": "shift {shift_mm:g} mm: {count} slice(s) moved past the end of the model and left out",
    "connectors_left_out": "{count} connector(s) left out — no spot there keeps a {wall_mm:g} mm wall from the outline and from "
                           "the other connectors (the 3D view marks each place with a ring): move the points inward or make "
                           "the dowel diameter smaller",
    "connectors_left_out_lines": "{count} connector(s) left out — no spot there keeps a {wall_mm:g} mm wall from the outline "
                                 "and from the other connectors (the 3D view marks each place with a ring): move the lines "
                                 "inward or make the dowel diameter smaller",
    "standoffs_left_out": "{count} connector(s) left out — no spot there has room for a standoff's {body_mm:.3g} mm body and a "
                          "{wall_mm:g} mm wall round it (the 3D view marks each place with a ring): move the points inward or "
                          "make the standoff shoulder or the dowel diameter smaller",
    "standoffs_left_out_lines": "{count} connector(s) left out — no spot there has room for a standoff's {body_mm:.3g} mm body "
                                "and a {wall_mm:g} mm wall round it (the 3D view marks each place with a ring): move the "
                                "lines inward or make the standoff shoulder or the dowel diameter smaller",
    "bare_no_line": "{count} pair(s) of slices got no connector — none of the {lines} line(s) passes through the material of "
                    "both: add a line that does (+ line on the Technique tab draws one up the middle of the model to start "
                    "from), or set placement to aligned",
    "bare_too_big": "{count} pair(s) of slices got no connector — a {d_mm:g} mm one does not fit them: {remedy}, or set connect "
                    "to none and line them up by eye",
    "bare_fits": "set the dowel diameter to about {fits_mm:g} mm",
    "bare_strips": "they overlap only in strips too narrow to hold one — fewer slices, a thicker hollow wall, or set connect to tab",
    "dowels_shown": "hide dowels: {count} pair(s) of layers have no covered room for two dowels and keep theirs where they "
                    "can show — {parts}",
    "dowel_point_unused": "dowel point ({x_mm:g}, {y_mm:g}) is cut in no pair of slices: it is outside the material, or too "
                          "near its edge for the hole and its wall (a ring marks each such place) — alt-click nearer the "
                          "middle of a slice",
    "pins_small": "standoff pins {across_mm:g} mm across print as two halves {half_mm:.2g} mm high. No print has confirmed a "
                  "pin this small yet: print one to check. For bigger pins, set the dowel diameter to {min_mm:g} mm or more",
    "pins_short": "{count} standoff pin(s) in shared holes are {long_mm:g} mm long: half the layer. No print has confirmed a "
                  "pin this short yet: print one to check. For longer pins, set dowel placement to random: then most holes "
                  "take one standoff, whose pin is as long as the layer is thick. Or use thicker sheet",
    "pins_short_random": "{count} standoff pin(s) in shared holes are {long_mm:g} mm long: half the layer. No print has "
                         "confirmed a pin this short yet: print one to check. For longer pins, use thicker sheet",
    # ---- folded panels (lamina/core/modes/folded.py; the merged faces' reasons: lamina/core/mesh.py flatten)
    "hinge_too_thick": "hinge {hinge_mm:g} mm is not thinner than the {t_mm:g} mm sheet: there is nothing to cut a groove in, "
                       "so no fold is grooved. Set `hinge` below the sheet thickness",
    "joint_needs_print": "the {joint} joint is for printed panels: it needs a printed material, a `hinge` above 0 and `score "
                         "side` inside (its walls stand on the face that is up on the bed). The seams are left plain",
    "too_many_triangles": "{asked} {want} triangles, more than {limit}: set the facet size to {need_mm:.0f} mm or more{more}. "
                          "Simplified to {cap} triangles so you can still see the result.",
    "asked_facet": "facet {facet_mm:g} mm needs",
    "asked_every": "facet 0 keeps every triangle of this model —",
    "limit_separate": "the {cap} separate faces this will cut",
    "limit_unfold": "the {cap} this can unfold",
    "or_separate": ", or use `separate` faces",
    "every_face_removed": "every face of the model is removed: nothing is left to cut. Put some faces back (the `select faces` "
                          "tool in the 3D view)",
    "clips_small": "the clips stand on {area:.0f} mm² on the bed and are {tall_mm:g} mm tall: small clips come off the bed and "
                   "break. Set `snap wall` to {need_mm:g} mm: the walls and the clips over them grow taller, and the clips stand on more",
    "clicks_smaller": "{count} click joint(s) are made smaller to fit a narrow frame or a short seam (seams {seams})",
    "no_click": "{part} has no click joint on any of its seams ({seams}): nothing holds it to the rest. Make the windows smaller "
                "(`windows in faces`), use bigger triangles, or a smaller `click size`",
    "clicks_lowered": "{count} click joint(s) on short seams have a lower tooth, so their bar is not stretched past what "
                      "{material} takes: they hold less (seams {seams})",
    "clicks_located": "{count} seam(s) close in the same motion as one with a click: they have a locator, the tooth without "
                      "its ridge, so only one click goes in at a time (seams {seams})",
    "clicks_stiff": "{count} click joint(s) are stiff: about {kg:.0f} kg to press one shut, and its bar must stretch {stretch:.0f} "
                    "% to let the tooth past ({material} takes about {most:g} %). They may not go in, or break. Lower `tooth "
                    "height`, `bar thickness` or `bar support`, or print one seam to try it",
    "seams_plain": "{count} seam(s) left plain: they bend past what the {joint} joint can do (up to {out_deg:.0f}° outward and "
                   "{in_deg:.0f}° inward). {seams_list}. Glue them: a plain seam's edges are cut to meet face to face",
    "joint_click": "click",
    "joint_clip": "clip (snap)",
    "seam_why": "seam {seam}: {why}",
    "bends_out": "it bends {deg:.0f}° outward, more than {most:.0f}°: its walls would lean too far to print",
    "bends_in": "it bends {deg:.0f}° inward, more than {most:.0f}°: its walls would start more than {reach_mm:g} mm out over the edge",
    "numbers_left_off": "{count} seam number(s) left off — no room beside the edge for a legible one (seams {seams}): the other "
                        "side of each seam still carries it; a smaller font or a bigger facet size gives them room",
    "seams_without": "{count} seam(s) without a {what} — no room inside the triangle even after shrinking the joint (seams "
                     "{seams}): {cure}",
    "joint_seam_number": "seam number",
    "joint_hole": "hole",
    "joint_rib_slot": "rib slot",
    "joint_rib_handle": "rib big enough to handle",
    "joint_tongue_slot": "tongue slot",
    "joint_puzzle_hole": "puzzle hole",
    "joint_click_why": "click joint ({why})",
    "joint_snap_why": "snap wall ({why})",
    "why_no_room": "no room beside the joints and folds next to it",
    "why_seam_short": "the seam is too short",
    "why_clip_short": "the seam is too short to slide a clip on",
    "why_frame_narrow": "the frame beside the window is too narrow",
    "why_bar_stiff": "a bar {span_mm:g} mm long cannot bend far enough for a tooth even {low_mm:g} mm high: a longer seam, or "
                     "a smaller `click size`",
    "why_tooth_walls": "the tooth needs walls {high_mm:.1f} mm high: raise `snap wall`",
    "cure_click": "use bigger triangles or a smaller `click size`",
    "cure_click_walls": "use bigger triangles or a smaller `click size`; or the clip joint, whose walls need no tooth",
    "cure_snap": "use bigger triangles",
    "cure_joint": "use fewer triangles (`simplify`), a bigger model, or smaller hole_d / inset / rib_w",
    "press_into": "{count} seam edge(s) press up to {press_mm:.1f} mm into the next panel, beyond the {give_mm:.1f} mm that "
                  "{t_mm:g} mm {material} gives: the panels will not close there. {remedy}",
    "press_cut_back": "Use a joint with no tab on the edge (seam, rivet, laced, strip, rib) with `edge fit` inner, so the edge is cut back",
    "press_too_small": "The faces there are too small to cut back that far: use a thinner sheet or a bigger facet size",
    "joints_reduced": "{count} joint(s) made smaller than asked to fit their triangle — fine for paper, check strength for metal",
    "no_grooves_here": "this build cannot cut the fold grooves into the print files (it runs in the browser): the panels would "
                       "export plain and not fold. Export the print plates from the installed app",
    "too_many_panels": "unfolding gave {panels} panels for {faces} faces — use a bigger facet size or enlarge the sheet",
    "unfolded": "unfolded {faces} triangles into {panels} panel(s), {seams} seams{removed}",
    "faces_removed": "; {count} faces removed",
    "cut_off_pieces": "{count} piece(s) of the surface are cut off from the rest by the faces you removed, and are cut as "
                      "panels of their own ({parts}): remove their faces too if they are not wanted (the `select faces` tool "
                      "in the 3D view)",
    "merged_unmade": "{count} of the {groups} groups of faces you merged are left as they are: {why_list}. Select faces that "
                     "lie side by side in one piece, or unmerge them (the `select faces` tool in the 3D view)",
    "merge_too_few": "fewer than two faces are there now",
    "merge_not_one_piece": "they are not one piece with one rim (several pieces, a hole in the middle, or the whole model)",
    "merge_turn": "they turn more than a quarter turn away from each other",
    "merge_rim_crosses": "their rim crosses itself when it is laid flat",
    "seams_lost": "{count} of the {chosen} seams you chose are on no edge of the model as it is now, and are left out: the "
                  "facet size, the model or its size changed after you chose them. Choose them again (the `put a seam` tool "
                  "in the 3D view), or go back to the settings you chose them with",
    "wall_thin": "{count} face(s) lie on a wall of the model thinner than two sheets (down to {thin_mm:.1f} mm, the sheet is "
                 "{t_mm:g} mm): the panel on the far side of that wall is in the way. Use a thinner sheet, or make the wall "
                 "thicker (Model tab: thicken)",
    "folds_cannot_close": "{count} fold(s) cannot close in {t_mm:g} mm sheet: folding takes depth × tan(bend / 2) off the "
                          "inside of the bend on each side of a fold, and here the folds around a face need more than the "
                          "whole face. Use a thinner sheet or a bigger facet size, or round the model less tightly: a curve "
                          "needs a radius bigger than the sheet is thick",
    "paper_thick": "paper thickness {paper_mm:g} mm is not thinner than the {t_mm:g} mm panels: the windows would be printed "
                   "solid, so they are left open. Set `paper thickness` below the sheet thickness",
    "folds_crack": "{count} fold(s) in {t_mm:g} mm {material}: {why}. Cut every face as its own panel (separate) and join them "
                   "with a joint that needs no fold (rib, rivet or laced), or use a thinner or foldable material",
    "cracks": "it does not fold, it cracks along the line",
    "folds_up_to": "it folds along a score up to about {most_mm:g} mm",
    "fix_separate_ribs": "every face its own panel, joined by ribs",
    "fix_separate_ribs_note": "rigid panels, each rib cut at its seam's angle and slotted in from the back",
    "tab_reduced": "seam {seam}: tab would overlap or touch the panel on either side — reduced to a plain seam (lower tab_h)",
    # ---- plaques: slices standing on a plate (lamina/core/modes/plaque.py, plate.py)
    "size": "{w_mm:.0f} × {h_mm:.0f} mm",
    "plate_file": "plate file: {notes_items}",
    "plate_file_error": "plate file: {error}",
    "fix_plate_rounded": "use a rounded rectangle",
    "plate_axis": "the slices stand on the plate, so their direction cannot be {axis}, the axis the plate is square to",
    "fix_slice_along": "slice along {axis}",
    "sink_too_deep": "sink = {sink_mm:g} mm is the whole depth of the model ({depth_mm:.0f} mm): nothing is left in front of the plate",
    "nothing_stands": "nothing stands on the plate: at sink {sink_mm:g} mm no slice reaches it with room for a tooth, so every "
                      "slice would float — sink the model further into the plate, or put another side of it against the plate",
    "fix_back_sink": "back of the model {back}, sink {sink_mm:g} mm",
    "fix_sink": "sink {sink_mm:g} mm",
    "fan_radius": "radius = {radius_mm:g} mm: {halves} half-slices of {t_mm:g} mm need a hole of at least {least_mm:.1f} mm "
                  "radius, or their inner ends collide",
    "fix_radius": "radius {radius_mm:g} mm",
    "fix_radius_auto": "radius automatic",
    "teeth_fewer": "{count} stretch(es) on the plate too short for {teeth} teeth, given fewer ({parts}): a narrower tooth width fits more",
    "floating_left_out": "{count} floating piece(s) left out, no slice beside them can hold them: {pieces_items}{more}",
    "piece_sized": "{part} ({size})",
    "piece_left_out": "a piece of this slice ({size}) is left out: it does not reach the plate and no slice beside it can hold it",
    "floating_hang": "{count} floating piece(s) hang from the slice beside them on spacers",
    "few_spacers": "a hanging piece of this slice has room for {count} spacers, not 3, and may turn or tilt: use fewer slices "
                   "or thinner material, or a smaller spacer width",
    "one_spacer": "a hanging piece of this slice has room for {count} spacer, not 3, and may turn or tilt: use fewer slices or "
                  "thinner material, or a smaller spacer width",
    "floating_few_spacers": "{count} floating piece(s) had room for fewer than 3 spacers and may turn or tilt ({parts}): fewer "
                            "slices or thinner material give them room, and so does a smaller spacer width",
    "spacers_tilted": "{count} floating piece(s) hang on spacers that stand {tilt:.0f}° off square in their slots and are loose "
                      "there: more planes make the fan denser, and the spacers stand squarer",
    "plate_slots_close": "{count} pair(s) of plate slots are less than {min_mm:g} mm apart — the plate would break between them "
                         "(closest: {a} and {b}, {apart_mm:.1f} mm): more space between the slices, fewer or narrower teeth, "
                         "or a lower min_feature",
    # ---- radial fans (lamina/core/modes/radial.py)
    "axis_no_length": "axis {axis} has no length: give it a start and an end (they are the same point)",
    "spine_one_plane": "spine: axes side by side on one plane share exactly one plane — cut 1 instead of {count}. Put every "
                       "axis on one line for a fan of spines",
    "spine_axes_apart": "spine: the axes are not on one plane ({off_mm:.0f} mm off it) — no single sheet passes through all of "
                        "them, so nothing joins one fan to the next. Move an axis, or one of its ends, until they lie on one plane",
    "fix_axes_one_plane": "put the axes on one plane (moves each end by up to {off_mm:.0f} mm)",
    "fix_axes_one_plane_note": "every axis end moved onto the plane nearest to all of them; the spine then runs through every axis",
    "radial_too_many": "{axes} axes × ({halves} half-slices + {rings} rings) is over the {most} this can plan: fewer radial "
                       "planes, fewer rings, or fewer axes",
    "core_too_small": "core_d = {core_mm:g} mm is too small: {halves} half-slices of {t_mm:g} mm collide at the axis — core_d "
                      "must be ≥ {need_mm:.0f} mm (or fewer radial planes, or thinner material)",
    "ring_hole_too_big": "hole_d = {hole_mm:g} mm leaves no wall between the ring hole and the slots — must be ≤ {most_mm:.0f} mm",
    "no_rings": "no ring slices — nothing holds the half-slices",
    "spine_unreached": "spine: no ring of lobe {lobe} can reach the spine without cutting it apart — move that axis so one of "
                       "its rings sits nearer the neck, or add a ring",
    "fix_add_ring": "add a ring slice at {axis} = {at_mm:.0f} mm",
    "fix_add_ring_note": "rings are spread evenly; for an exact position use offset on the nearest ring",
    # ---- band lattices (lamina/core/modes/bands.py)
    "bands_one_family": "band lattice: turn on at least two of x, y and z bands — one family alone has nothing to cross",
    "fix_add_bands": "add {family} bands",
    "band_wall_thin": "band wall {wall_mm:g} mm is thinner than min_feature ({min_mm:g} mm): the bands would break",
    "fix_wall": "wall {wall_mm:g} mm",
    "band_crosses_one": "crosses only {other} — held at one place, it can turn: move it toward the middle (offset), or delete it",
    "band_crosses_none": "crosses no other band — held at one place, it can turn: move it toward the middle (offset), or delete it",
    "band_shallow": "meets {other} at a shallow angle to the surface: the joint is {long_mm:.0f} mm long, over 3 × the wall — "
                    "loose and weak there: move one of them (offset)",
    "band_slots_close": "two of its slots are closer than {min_mm:g} mm: the wall between them would snap — move it (offset) "
                        "or a band it crosses",
    "band_locked": "cannot slide in whole: its joints with the bands placed before it slide in different ways — turn on `cut "
                   "locked bands`, or delete it",
    "piece_blocked_by": "{part} cannot slide in: {other} is in its way — move one of them (offset), or change the assembly order",
    "piece_blocked": "{part} cannot slide in: no way along its slots is clear — move one of them (offset), or change the "
                     "assembly order",
    "corner_cut_off": "{part} is the corner between its slots for {a} and {b}, cut off: there both bands box it in, and the "
                      "pieces beside it can only slide in without it — it has no joint: glue it in last",
    "piece_no_joint": "{part} has no joint: only glue at its cuts holds it — move the band or one it crosses (offset) to give it one",
    "assembly": "assembly: {order} — the {first} bands go in whole, then the other {count} pieces one at a time, each slid in "
                "along its slots, in an order worked out piece by piece; {cuts} cut(s) let the locked bands in{off}{corners}",
    "assembly_cutting_off": " (cutting is off)",
    "assembly_corners": "; {count} corner(s) between two slots cut off, glued in last",
    "graze_moved": "moved off a grazing joint (`move grazing bands`): {moved_list}",
    "band_moved": "{part} {by_mm:+.1f} mm, {why}",
    "graze_why": "its line with {other} ran {run_mm:.0f} mm along {wall}'s wall",
    "band_cuts_missed": "{count} of the {needed} cut(s) it needs to slide in found no clean place between its joints (slots in "
                        "the way, or a solid wall): it cannot go in as it is — cut it there by hand, or move it or a band it "
                        "crosses (offset)",
    "band_stuck": "{count} piece(s) longer than `max_length` or too big for the sheet found no clean place to be cut (slots "
                  "close together all along): cut by hand, or move a band it crosses (offset)",
    "band_butt_joints": "{count} of its {made} cut(s) are plain butt joints — no room for a tongue or tab there (joints close "
                        "together, or a narrow wall), or the piece slides along the cut, not into it: glue those",
    # ---- interlocked grids and curves (lamina/core/modes/interlocked.py, curve.py)
    "fix_add_1st": "add a 1st-family slice at {at_mm:g} mm",
    "fix_add_2nd": "add a 2nd-family slice at {at_mm:g} mm",
    "fix_add_spine": "add a spine ({total} in total)",
    "fix_add_rib": "add a rib ({total} in total)",
    "branch_no_length": "branch {branch} has no length: give it a start and a tip (they are the same point)",
    "branch_joint_past": "branch {branch}: its joint (J-{branch}) is moved past its tip",
    "branch_unheld": "branch {branch}: its start is past the body's ribs, nothing holds it — extend the curve over it, or "
                     "move the start (J-{branch}) into the body",
    "ribs_turned": "{count} rib(s) turned less than the curve so they do not cross inside the model or run past the spines; "
                   "a gentler curve or fewer ribs keeps them perpendicular",

    # ---- one-click fixes: a button's title (lamina/core/checks.py suggest_fixes)
    "fix_dowels": "hold the stack with dowels",
    "fix_pegs_spacers": "hold the stack with pegs and spacers",
    "fix_pegs": "hold the stack with pegs",
    "fix_round": "round the model {round_mm} mm",
    "fix_round_why": "round the model {round_mm} mm ({why})",
    "why_merges_gaps": "merges thin gaps",
    "why_merges_island": "merges it into the body",
    "fix_notch": "notch ratio {ratio}",
    "fix_gap_zero": "gap 0 (touching, glued)",
    "fix_smaller_connectors": "smaller connectors ({d_mm:g} mm)",
    "fix_smaller_holes": "smaller holes ({d_mm:g} mm)",
    "fix_bigger_connectors": "bigger connectors ({d_mm:g} mm)",
    "fix_move": "move {part} {by_mm:g} mm",
    "fix_move_back": "move {part} −{by_mm:g} mm",
    "fix_move_centre": "move {part} {step_mm:.0f} mm toward the centre",
    "fix_delete": "delete {part}",
    "fix_delete_group": "delete the group ({count} parts)",
    "fix_grow": "grow {part}'s outline {grow_mm:g} mm (bridges become ≥ {min_mm:g} mm)",
    "fix_thicken": "thicken the model {by_mm} mm",
    "fix_reset_part": "reset tilt / roll / offset of {part}",
    "fix_trim_thin": "trim thin spots off every part",
    "fix_next_outline": "engrave the next layer outline",
    "fix_add_dowel": "add a dowel at ({x_mm:g} mm, {y_mm:g} mm)",
    "fix_merge_faces": "merge the faces under {under_mm:g} mm into their neighbours",
    "fix_bigger_facets": "bigger triangles (facet {facet_mm:g} mm)",
    "fix_smaller_joints": "smaller joints",

    # ---- what to do about it: the end of a sentence above
    "remedy_glued_island": "a tiny glued island: fiddly to handle, round / thicken the model to merge it",
    "remedy_too_small": "too small to cut and handle: delete it, enlarge the model, or lower min_part",
    "remedy_connector_size": "it is drawn at the connector's size: use a bigger dowel_d",
    "remedy_thicken_or_delete": "thicken / round the model, use thicker material, or delete it",
    "remedy_trim_thin": "trim thin spots (the part ends blunt there), move the slice (offset), or thicken / round the model",
    "remedy_thicken_or_min_feature": "thicken / round the model, or lower min_feature",
    "remedy_round_or_min_feature": "thicken / round the model or lower min_feature",
    "smaller_dowel": "a smaller dowel",
    "smaller_standoff": "a smaller standoff shoulder or dowel",
    "how_alt_click": "(alt-click there, or the fix below)",
    "how_alt_click_line": "(alt-click there for a line up through it)",
    "how_set_aligned": "(set placement to aligned to place your own)",
}


SEP = {"list": "; ", "items": ", "}     # how a list param's sentences are said one after another, by its name's ending
listed = lambda k: k.rsplit("_", 1)[-1] in SEP   # noqa: E731


def say(code: str, kind: str = "", about: dict | None = None, **params) -> Issue:
    """The sentence `code` says with `params`, as an Issue: `kind` and `about` are what the fixes read (Issue)."""
    text = {k: SEP[k.rsplit("_", 1)[-1]].join(v) if listed(k) else v for k, v in params.items()}   # a list of sentences, said one after another
    said = Issue(MESSAGES[code].format(**text), kind, **(about or {}))
    said.code, said.params = code, params
    return said


def coded(said) -> dict | None:
    """What a page needs to say `said` in its own language: {code, params}, a param that is a sentence of its own
    coded too. None for a sentence that has no code yet (it reads the English text)."""
    if not getattr(said, "code", ""):
        return None
    one = lambda v: coded(v) or v if isinstance(v, str) else v
    return {"code": said.code, "params": {k: [one(x) for x in v] if listed(k) else one(v) for k, v in said.params.items()}}


def collect(plan: dict) -> dict:
    """Every coded sentence of a built plan, by its English text: what the page shows (the plan's own lists, each
    part's, the dropped parts') and the one-click fixes' titles and notes."""
    out = {}

    def add(texts):
        for t in texts or ():
            c = coded(t)
            if c:
                out[str(t)] = c

    def fixes(fs):
        for f in fs or ():
            add([f.get("error")])
            for o in f.get("options", ()):
                add([o.get("title"), o.get("note")])

    for k in ("notes", "warnings", "errors", "left_out"):
        add(plan.get(k))
    fixes(plan.get("fixes"))
    for sl in (*plan.get("slices", ()), *plan.get("dropped", ())):
        add(sl.get("errors")); add(sl.get("warnings")); fixes(sl.get("fixes"))
    return out
