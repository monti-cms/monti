# @monti-cms/ui

Monti의 조합 부품: 대화상자(와 확인 대화상자), 툴팁, 배너, 빈 화면, 토스트, 사이드바, 검색칸, 일괄 작업 막대, 언어 표시, 떠 있는 패널, 편집 화면 윗줄. shadcn/ui(base-nova, Base UI)의 짜임을 따르고 `@monti-cms/shared-ui`의 Monti 테마가 주는 Tailwind v4 유틸리티로만 모양을 내서, 자기 값이나 스타일시트 없이 밝은/어두운 테마와 깊이 단계(L0/L1/L2)를 그대로 따른다. shared-ui처럼 `className`·`style`은 받지 않는다.

AI 대화 부품은 shadcn의 대화 부품(`message-scroller`, `message`, `bubble`, `marker`, `attachment`, `trace`, `code-block`, `input-group`, `item`)을 따른다.

- `AiChatPanel`: `FloatingPanel` 위의 Monti AI 패널. 빈 대화(첫 질문 제안) 또는 대화, 생각하는 알약, 보내기 칸 자리가 선다. 머리 줄에는 대화 이름(기본 `새 대화`)과 버튼만 서고, Monti 표시는 여는 버튼과 빈 대화가 맡는다.
- `ChatThread`, `ChatItem`, `ChatMessage`, `ChatMarker`, `ChatAttachment`: 스크롤하는 대화 칸(`@shadcn/react`의 `MessageScroller`), 그 줄들, 사람의 다홍 말풍선과 AI의 바탕 없는 답, 나눔 줄, 붙인 파일.
- `ChatInput`: 보내기 칸(Enter로 보내고 Shift+Enter로 줄을 바꾸며, 입력기 조합 중의 Enter는 보내지 않는다. 답이 흘러드는 동안은 멈추기 버튼).
- `Trace`와 그 조각: AI가 한 일을 한 줄에 하나씩, 펼칠 수도 있게 보인다.
- `CodeBlock`과 그 조각: 코드 · 도구 출력 · 차이. `<CodeBlock>{string}</CodeBlock>`은 글자와 복사 버튼을 보인다.
- `ToolApprovalCard`: 대화 안의 도구 승인(1건은 바로, 여러 건은 체크박스로 한꺼번에).
- `InlineDiff`: 지금 열린 글에 대한 AI 제안을 본문 곁에 보인다. 충돌 띠가 설 수 있다.
- `MontiLauncher`: 패널을 여닫는 버튼. 테두리 없는 다홍 알약에 Monti의 눈만 서고(곁의 버튼과 같은 28 · 32 · 36px 높이), 기다리는 승인 수가 붙는다. `label`이나 `shortcut`을 주면 눈 옆에 그것이 선다.
- `MontiPet`: 몸 전체가 움직이는 Monti를 원 · 카드 없이 그대로 세운 버튼. 가리키면 살짝 떠오르고 기다리는 승인 수가 붙는다. 화면 구석에 두고 패널을 여는 선택 부품이다.
- `SuggestedText`, `SuggestionCard`, `SuggestionDiff`, `SuggestionMessage`, `ChatProposal`, `FieldSuggestion`: 본문 속 AI 제안 표시(취소선 · 밑줄 · 번호), 이어서 요청할 수 있는 제안 팝오버 카드, 대화 속 제안 줄, 입력칸 자리의 제안 상자.
- `PrefixInput`, `TagField`, `TagFieldAdd`, `ToggleButton`: 앞글이 붙은 주소 칸, 태그 칩 칸, 머리 줄 중립 토글 버튼.

```css
/* 앱 스타일시트: Monti 테마와 이 부품들이 쓰는 클래스 */
@import "@monti-cms/ui/theme.css";
```

```ts
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

`pnpm --filter @monti-cms/ui storybook`(포트 6009)으로 부품마다 문서 한 장과 상태들을 밝은/어두운 테마로, 화면 미리보기 세 장(목록 · 설정 · 편집)과 함께 본다.
