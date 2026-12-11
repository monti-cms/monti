# @monti-cms/ui

Composed components for Monti: dialog (and confirm dialog), tooltip, banner and empty state. They are built only from `@monti-cms/shared-ui` primitives and `--monti-*` tokens, so they follow light and dark and the depth levels (L0/L1/L2) without values of their own.

```ts
import "@monti-cms/ui/ui.css"; // also pulls in the shared-ui component styles
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

Rebuilt from scratch on top of the new tokens; the previous implementation was not carried over.
