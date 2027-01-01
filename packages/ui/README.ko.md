# `@monti-cms/ui`

Monti 통합 디자인 시스템: Tailwind v4 단일 테마 토큰(밝은·어두운 테마와 깊이 단계 L0/L1/L2), Base UI 원자 부품, Monti 브랜드 모션, 어드민 조합 부품을 한 패키지에 담는다.

디자인 시스템은 `docs/acceptance`에서 제외된다(소유자 결정).

## 구성

- `styles/theme.css`: 단일 원본 Tailwind v4 테마와 `--monti-*` 변수(기본 팔레트·모서리·그림자를 끄고 Monti 의미 토큰만 노출).
- `src/components/ui/`: Base UI · shadcn(`base-nova`) 원자 부품.
- `src/primitives/`: Monti 기초 부품(`ButtonLink`, `SplitButton`, `SecretInput`, `ActionInput`, `SegmentedControl`, `Chip`, `FileRow`, `StatusDot`, `Icon`, `MontiLogo`, `MontiEyes`, `MontiMotion`, `ThinkingIndicator`).
- `src/patterns/`: 어드민 조합 부품(`Dialog`, `ConfirmDialog`, `Tooltip`, `Banner`, `EmptyState`, `Toast`, `Sidebar`, `SearchInput`, `BulkActionBar`, `LocaleBadge`, `FloatingPanel`, `EditorTopbar`, `AiChatPanel`, `ChatThread`, `ChatMarkdown`, `ConversationList`, `ChatInput`, `Trace`, `CodeBlock`, `CodeEditorFrame`, `ToolApprovalCard`, `ProposalCard`, `SuggestionCard`, `SuggestedText`, `MontiLauncher`, `ToggleButton`, `IconPicker`).

`@monti-cms/ui/preview-bar`는 공개 사이트용 별도 진입점이다. `PreviewBanner`는 서버 컴포넌트에서 쓸 수 있는 막대로, 스타일을 인라인으로 갖고 있어 테마도 Tailwind도 필요 없다.

공개 부품은 외부 `className` · `style`을 받지 않으며, 모양은 `variant` · `size` 등 의미 속성으로만 고른다.

```css
@import "@monti-cms/ui/theme.css";
```

```ts
import { Button, ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

```sh
pnpm --filter @monti-cms/ui storybook      # 밝게·어둡게 문서와 스토리 (포트 6007)
pnpm --filter @monti-cms/ui test:stories   # 실제 Chromium 스토리 + 접근성 테스트
```
