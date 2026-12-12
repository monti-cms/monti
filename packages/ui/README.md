# @monti-cms/ui

Composed components for Monti: dialog (and confirm dialog), tooltip, banner, empty state, toast, sidebar, search input, bulk action bar, locale badge, floating panel and editor top bar. They follow shadcn/ui (base-nova, Base UI) structures and are styled only with the Tailwind v4 utilities of the Monti theme from `@monti-cms/shared-ui`, so they follow light and dark and the depth levels (L0/L1/L2) without values or stylesheets of their own. Like shared-ui, they take no `className` or `style`.

```css
/* app stylesheet: the Monti theme plus the classes these components use */
@import "@monti-cms/ui/theme.css";
```

```ts
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

`pnpm --filter @monti-cms/ui storybook` (port 6009) shows a docs page per component with its states in light and dark, and two screen previews (list and settings).
