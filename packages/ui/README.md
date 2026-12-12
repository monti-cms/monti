# @monti-cms/ui

Composed components for Monti: dialog (and confirm dialog), tooltip, banner, empty state, toast, sidebar, search input, bulk action bar, locale badge, floating panel and editor top bar. They follow shadcn/ui (base-nova, Base UI) structures and are styled only with the Tailwind v4 utilities of the Monti theme from `@monti-cms/shared-ui`, so they follow light and dark and the depth levels (L0/L1/L2) without values or stylesheets of their own. Like shared-ui, they take no `className` or `style`.

The AI chat parts follow the shadcn chat components (`message-scroller`, `message`, `bubble`, `marker`, `attachment`, `trace`, `code-block`, `input-group`, `item`):

- `AiChatPanel`: the Monti AI panel on a `FloatingPanel`, with an empty state (suggestions) or a conversation, a thinking pill and an input slot. Its header shows only the conversation's title (`새 대화` by default) and the actions; the launcher and the empty state carry Monti's mark.
- `ChatThread`, `ChatItem`, `ChatMessage`, `ChatMarker`, `ChatAttachment`: the scrolling thread (on `@shadcn/react`'s `MessageScroller`), its rows, the user's vermilion bubble and the assistant's plain answer, separators and attached files.
- `ChatInput`: the prompt box (Enter sends, Shift+Enter breaks the line, an IME composition's Enter does not send; a stop button while streaming).
- `Trace` and its parts: what the assistant did, one line each, optionally expandable.
- `CodeBlock` and its parts: code, tool output and diffs. `<CodeBlock>{string}</CodeBlock>` shows the text with a copy button.
- `ToolApprovalCard`: a tool approval in the chat (one at once, or several with checkboxes).
- `InlineDiff`: an AI suggestion for the open entry, shown beside the text, with a conflict strip.
- `MontiLauncher`: the button that opens the panel: a borderless vermilion pill with Monti's eyes (28, 32 or 36px tall, matching the button beside it) and a pending-approval count; with a `label` or `shortcut` it shows them beside the eyes instead.
- `MontiPet`: the full-body animated Monti as a bare button (no circle or card), floating slightly on hover, with a pending-approval count; an optional corner companion that opens the panel.
- `SuggestedText`, `SuggestionCard`, `SuggestionDiff`, `SuggestionMessage`, `ChatProposal`, `FieldSuggestion`: inline body proposals (strikethrough + underline + numbered anchor), popover review thread card with follow-up prompt, chat proposal rows and field-level suggestion box.
- `PrefixInput`, `TagField`, `TagFieldAdd`, `ToggleButton`: small screen controls for prefixed slugs, tag chip editors and neutral pressed topbar toggles.

```css
/* app stylesheet: the Monti theme plus the classes these components use */
@import "@monti-cms/ui/theme.css";
```

```ts
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

`pnpm --filter @monti-cms/ui storybook` (port 6009) shows a docs page per component with its states in light and dark, and three screen previews (list, settings and editor).
