# `@monti-cms/shared-ui`

The Monti design system: tokens and the primitives built on them (Base UI underneath, Lucide icons). Rebuilt from the approved mockups; the previous implementation is gone.

The design system is exempt from `docs/acceptance` (owner decision), so it has no acceptance conditions.

## Tokens

Two sources, one generator (`scripts/build-tokens.ts`):

- `tokens/base.json`: raw values with no meaning. Light and dark palette (including the dark fill table per depth level), the radius scale (5 6 7 8 9 11 12 14 15 16 20), depth levels L0/L1/L2 and shadows, the Pretendard type scale, spacing (4 px grid) and control sizes.
- `tokens/semantic.json`: what a value is for (`surface-*`, `field`, `button`, `chip`, `border`, `divider`, `ink`, `label`, `muted`, `primary`, `ai-text`, `focus`, `error`, `hover`, `selected`, radius and text roles), as references to base tokens. `light`, `dark`, and `dark-level` (the fills that step up per depth level).

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # styles/base.css, styles/semantic.css, styles/theme.css, tokens/tokens.json
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: outputs are fresh, and text contrast holds
```

Dark is `.dark` or `[data-theme="dark"]` on any ancestor. A surface sets its depth with `data-monti-level="0|1|2"`; in dark, fields, secondary buttons, chips and the AI text re-bind to the fill that is lighter than that surface (at least 1.35:1). Light is the same at every level.

**AI text.** An AI-filled value is shown by colouring the value itself with `--monti-ai-text` (light `#c8231f`; dark `#fc7266`, `#ff8477`, `#ff9a8c` per level so it stays at 4.5:1 on that level's fills), with no underline, glow or tint. `scripts/check-contrast.ts` fails the build if text on any surface or fill drops below its minimum.

Values the mockups did not fix were derived: `chip-hover` (light), `primary-hover`, and the level 2 dark error text.

## Tailwind theme

`styles/theme.css` (generated) imports the tokens, standard Tailwind v4 and `tw-animate-css`. Spacing, font sizes and weights are Tailwind's own (`h-8`, `px-3`, `gap-2`, `text-sm`). Colours, radii, shadows and fonts are Monti's only: `--color-*: initial` removes the default palette, so `bg-blue-500` or a shadcn name such as `bg-background` produces nothing. The one colour vocabulary is the semantic tokens (`bg-surface-0`, `bg-field`, `text-ink`, `text-label`, `border-border`, `outline-focus`, ...), plus `shadow-1`/`shadow-2`, the Monti radii and the `text-type-*` text roles. A consumer imports `@monti-cms/shared-ui/theme.css`; it also scans this package's `src` (`@source`).

Keyboard focus is `outline-2 outline-offset-2 outline-focus` on `:focus-visible`, never a box-shadow, so it never collides with `shadow-1`/`shadow-2` or a selected fill.

## Components

The parts are shadcn/ui (`base-nova`, `--base base`: Base UI underneath, Lucide icons) in `src/components/ui/`, with their Base UI structure, positioning and keyboard wiring kept and only colours, heights, radii and variants moved to Monti. Monti's own parts built on them (`SplitButton`, `SecretInput`, `SegmentedControl`, `Chip`, `StatusDot`, `AiText`, `Icon`, the logo and its Lottie motion `MontiMotion` / `ThinkingIndicator`) live in `src/primitives/`. The motion loads `lottie-web` and each state's JSON (`src/assets/lottie/`) only when it mounts, and shows the still logo on the server and under `prefers-reduced-motion: reduce`. The public parts take no `className` or `style`: look is chosen with `variant` and `size`. `components.json` records the shadcn setup; files added with the CLI must be rewritten to relative `.tsx` imports, because the package is consumed as source.

Storybook (`storybook`, `build-storybook`) has one story file per component and a generated docs page for each (`@storybook/addon-docs`), plus the light/dark component sheet.
