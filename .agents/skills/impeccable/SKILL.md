---
name: impeccable
description: "Visual hierarchy critique (Nielsen heuristics, cognitive load, persona walkthrough) and complexity distillation (removing cards-in-cards, redundant chrome, visual noise) for Operate-mode product UIs. Curated from pbakaus/impeccable (critique + distill + operate references only; no external binaries)."
metadata:
  source: pbakaus/impeccable
  version: 4.13.8-curated
---

Use this skill for **two focused post-implementation passes** on Monti Admin (an Operate-mode product UI):

1. **`critique`** — Diagnose visual hierarchy, cognitive load, and usability heuristics without editing code first.
2. **`distill`** — Strip redundant containers, borders, badges, copy, and nested cards so the primary task stands out cleanly.

For interaction craft and micro-polish, use `emil-design-eng`; for extreme data and broken-state stress tests, use `break-ui`; for Monti architecture and token rules, use `admin-ui` and `docs/design/admin/design.md`.

## Mode: Operate

Monti Admin is an **Operate** surface (dashboards, lists, editors, settings, data tables). Always read [reference/operate.md](reference/operate.md) alongside `docs/design/admin/design.md` so critiques judge by earned familiarity, scanability, restrained color, and task density — not marketing-page flair.

## Pass 1: `critique` (Read-Only Diagnosis)

Read [reference/critique-rubric.md](reference/critique-rubric.md) and inspect the rendered surface via `chrome-devtools` MCP (screenshots + live interaction at desktop `1440x900`, narrow `1024x768`, and mobile `390x844`). Do not judge from source code alone.

1. **Blind task walkthrough (usability):** Run 2–3 core user goals in the live browser without relying on source knowledge. Record click counts, dead clicks, backtracking, and hesitation points.
2. **Cognitive load check:** Score the 8-item Cognitive Load Checklist and Working Memory Rule (≤4 visible choices at any decision point) from `reference/critique-rubric.md`.
3. **Nielsen's 10 Heuristics (0–4):** Score every applicable heuristic honestly (4 = genuinely excellent; mark inapplicable ones `n/a`).
4. **Visual hierarchy & specificity:** Flag flat visual weight ("everything looks equally loud"), weak type/spacing contrast, competing primary actions, or generic AI template patterns.
5. **Prioritized findings (`F1`, `F2`, …):** Report each defect individually with severity (`P0`–`P3`), exact element/location, observed evidence (screenshot/DOM), and concrete fix.

## Pass 2: `distill` (Subtraction)

Read [reference/distill.md](reference/distill.md) and remove everything that does not earn its place:

- Flatten nested cards ("cards inside cards") and decorative borders/backgrounds that do not separate distinct regions.
- Reduce visible actions per area to one clear primary action, 1–2 secondary actions, and move the rest into overflow menus or progressive disclosure.
- Cut redundant labels, repeated explanations, and superfluous badges while preserving accessibility labels and required domain information.
- Re-check the rendered result via `chrome-devtools` MCP after cuts to confirm hierarchy and scanability improved without losing functionality.
