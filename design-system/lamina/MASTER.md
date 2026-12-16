# Lamina design system

The rules every page of the React frontend (`frontend/`) follows. A page that needs its own rules gets
`pages/<page>.md`, which overrides this file for that page only.

Made with the ui-ux-pro-max design-system search ("technical CAD maker tool desktop productivity", density 8,
motion 2, variance 3). Its palette (teal and orange) was replaced by the colours Lamina already has.

## Product

A local tool that turns a 3D model into flat parts for laser cutters, CNC routers and 3D printers. People use it at a
desk, on Windows (the Tauri app) or in a browser, for long sessions of small changes to many settings. The parts
and the model are what matter on screen; the settings around them stay quiet.

## Style: Swiss minimalism, dense

- A grid with clear alignment. Flat surfaces: one border, no gradients, shadows only on menus and popovers.
- Dense: spacing steps of 4, 8, 12, 16 and 24 px. A setting row is a label, its control and at most two lines of help.
- Settings are disclosed in steps: the basic ones first; "All settings" shows the rest. A changed setting always shows.
- Motion is functional only: 150–200 ms colour and opacity changes. No entrance animations. `prefers-reduced-motion`
  turns transitions off.
- Icons are Lucide SVGs, never emoji. An icon-only button has an `aria-label`.

## Colour

Dark is the default; light is available. Tokens are the shadcn semantic ones in `frontend/src/index.css`.
Components use tokens (`bg-card`, `text-muted-foreground`), never hex values.

| Role | Dark | Light |
|---|---|---|
| background | `#141517` | white |
| card, sidebar | `#1c1d21` | white |
| popover, muted | `#232429` | neutral |
| border | `#2f3138` | neutral |
| foreground | `#e6e6e3` | near black |
| muted foreground | `#a3a4ab` | neutral 556 |
| primary, ring (the logo's blue) | `#4f8cff` on `#0b1020` | `#2c5cb0` on white |
| destructive (errors) | `#ff6b6b` | shadcn red |
| warning | `#f5b642` | `#9a6400` |
| success | `#5fcf80` | `#1f7a3d` |

Text is at least 4.5:1 against its background. An error, warning or note is not told by colour alone: each has a
title.

## Type

- Inter Variable, served from the app (`@fontsource-variable/inter`). Never from a CDN: the desktop app runs offline.
- Body text is 14 px (`text-sm`); help text is 12 px (`text-xs`) and nothing is smaller.
- Numbers use tabular figures, so columns of values line up.
- Numbers in the plan's sentences are written as Python writes them, in every language (see `src/lib/say.ts`).

## Layout

- A header, a settings sidebar (400 px) and the work area. The work area holds the 3D view and the sheets.
- The sidebar scrolls on its own; the work area keeps its place.
- At least 1024 px wide. The desktop app is never narrower. Under 1024 px, the sidebar goes above the work area.

## Feedback

- A slice in progress shows a spinner and the words "slicing…" in a `role="status"` region. The last result stays
  on screen until the new one replaces it.
- A failed slice says why, in the page's language when the error has a code. The settings are kept.
- Errors, warnings and notes are listed above the sheets, each list under its title.

## Forms

- Every control has a visible label (shadcn `Field` and `FieldLabel`). A placeholder is never the only label.
- A label starts with a capital letter: the catalogue keeps it in lower case, and CSS capitalises it.
- Help that is longer than two lines is cut at two lines; the whole text is in the label's `title`.
- A file is chosen with a button that names what it opens, not the browser's own "Choose File".

## Before handing over a page

- No emoji icons; the pointer cursor on every clickable control; hover changes in 150–300 ms.
- Text contrast is at least 4.5:1 in dark and light.
- Focus is visible for keyboard navigation.
- `prefers-reduced-motion` is respected.
- The page works at 1024, 1440 and 1920 px wide.
