---
name: screen-build
description: End-to-end workflow for building, updating, or auditing a Monti admin screen. Load before starting screen work or filling missing interactions/tests on an existing screen.
---

# Monti Admin Screen Workflow

Static mockups only show the resting state. Non-visual interactions (validation, destructive confirms, undo idempotency, keyboard/IME, nested structures, scope resets, dark mode) are easy to drop unless enumerated up front. Follow this order.

## 1. Scope & Boundary Check

1. Read `docs/refactor/admin.md` and the relevant screen spec/mockup.
2. Separate **in-scope flows** from **intentionally excluded features** (see `admin-ui` skill) before writing code.
3. Check `packages/shared-ui/src/index.ts` and `packages/ui/src/index.ts` for existing parts; never duplicate a component inside `packages/admin`.

## 2. Scenario Checklist First (Before Editing Screen Code)

Before changing screen logic, list every user-facing state and failure mode for the screen:

- **Empty & no-match states** (0 items vs filtered 0 items, reset filter)
- **Scope/filter changes** (clearing stale row selection, clamping page before slicing)
- **Keyboard & IME** (`Enter`, `Backspace`, `/`, `⌘B`, `⌘J`, Korean IME `isComposing || keyCode === 229`)
- **Write safety** (required/duplicate validation before publish, unsaved-change leave guard, concurrent edit conflict comparison)
- **Destructive safety** (confirm dialog for published entries / in-use media / permanent delete / structural settings; idempotent undo toast; trash restore resets to `draft`)
- **Nested & dynamic data** (schema fields beyond `posts` like `tags`/`people` `name` & `role`, nested list/quote blocks, live media usage across fields + body)

Turn these scenarios into concrete Vitest tests (`packages/admin/src/**/*.test.tsx`) so regressions fail immediately.

## 3. Build Parts → Screen

1. Load `admin-ui` skill rules.
2. Add or extend reusable parts in `packages/ui` first (with unit tests and stories).
3. Implement or update the screen in `packages/admin`, keeping `src/i18n/ko.ts` and `src/i18n/en.ts` in lockstep.
4. Keep duplication at 0% (`jscpd`) by sharing helpers in `src/app/demo.tsx` or dedicated screen helper modules.

## 4. Guidelines & Real Browser Verification

1. Run the `web-design-guidelines` skill checklist over every touched screen/part (accessibility, `:focus-visible`, form attributes, typography, contrast, reduced motion).
2. Verify real interactions in a headless browser (Playwright) at **1440×900 (light & dark)**:
   - No console or runtime errors.
   - Click, type, drag, filter, toggle panels, and test mid-action states (bulk bar, open AI dock, dialogs, floating panels).
   - Inspect rendered screenshots for truncation, sticky header behavior, axis alignment, and contrast.

## 5. Package Verification Gate

Pass the full verification gate listed in `admin-ui` (`biome`, `tokens:check`, `typecheck`, `test`, `lint:deps`, `lint:unused`, `lint:dup`, `build`) across `shared-ui`, `ui`, and `admin` before handing off.
