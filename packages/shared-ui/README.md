# `@monti-cms/shared-ui`

The Monti design system: tokens and the primitives built on them (Base UI underneath, Lucide icons). Rebuilt from the approved mockups; the previous implementation is gone.

The design system is exempt from `docs/acceptance` (owner decision), so it has no acceptance conditions.

## Tokens

Two sources, one generator (`scripts/build-tokens.ts`):

- `tokens/base.json`: raw values with no meaning. Light and dark palette (including the dark fill table per depth level), the radius scale (5 6 7 8 9 11 12 14 15 16 20), depth levels L0/L1/L2 and shadows, the Pretendard type scale, spacing (4 px grid) and control sizes.
- `tokens/semantic.json`: what a value is for (`surface-*`, `field`, `button`, `chip`, `border`, `divider`, `ink`, `label`, `muted`, `primary`, `ai-text`, `focus-ring`, `error`, `hover`, `selected`, radius and text roles), as references to base tokens. `light`, `dark`, and `dark-level` (the fills that step up per depth level).

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # styles/base.css, styles/semantic.css, tokens/tokens.json
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: outputs are fresh, and text contrast holds
```

Dark is `.dark` or `[data-theme="dark"]` on any ancestor. A surface sets its depth with `data-monti-level="0|1|2"`; in dark, fields, secondary buttons, chips and the AI text re-bind to the fill that is lighter than that surface (at least 1.35:1). Light is the same at every level.

**AI text.** An AI-filled value is shown by colouring the value itself with `--monti-ai-text` (light `#c8231f`; dark `#fc7266`, `#ff8477`, `#ff9a8c` per level so it stays at 4.5:1 on that level's fills), with no underline, glow or tint. `scripts/check-contrast.ts` fails the build if text on any surface or fill drops below its minimum.

Values the mockups did not fix were derived: `chip-hover` (light), `primary-hover`, and the level 2 dark error text.
