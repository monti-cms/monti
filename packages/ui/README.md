# `@monti-cms/ui`

Monti's unified design system: Tailwind v4 theme tokens (light, dark, and depth levels L0/L1/L2), Base UI primitives, Monti brand motion, and composed admin patterns.

The design system is excluded from `docs/acceptance` (owner decision).

## Structure

- `styles/theme.css`: single-source Tailwind v4 theme and `--monti-*` CSS custom properties (resets default Tailwind color/radius/shadow palettes so only Monti semantic tokens exist).
- `src/components/ui/`: atomic Base UI / shadcn (`base-nova`) primitives.
- `src/primitives/`: Monti-specific primitives (`SplitButton`, `SecretInput`, `SegmentedControl`, `Chip`, `StatusDot`, `AiText`, `Icon`, `MontiLogo`, `MontiEyes`, `MontiMotion`, `ThinkingIndicator`).
- `src/patterns/`: composed admin components (`Dialog`, `ConfirmDialog`, `Tooltip`, `Banner`, `EmptyState`, `Toast`, `Sidebar`, `SearchInput`, `BulkActionBar`, `LocaleBadge`, `FloatingPanel`, `EditorTopbar`, `AiChatPanel`, `ChatThread`, `ChatInput`, `Trace`, `CodeBlock`, `ToolApprovalCard`, `InlineDiff`, `MontiLauncher`, `MontiPet`, `Suggestion*`, `PrefixInput`, `TagField`, `ToggleButton`).

Public exports never accept external `className` or `style` props; appearance is selected via semantic `variant` and `size` props.

```css
@import "@monti-cms/ui/theme.css";
```

```ts
import { Button, ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

```sh
pnpm --filter @monti-cms/ui storybook      # docs and stories in light & dark (port 6007)
pnpm --filter @monti-cms/ui test:stories   # real Chromium story + a11y tests
```
