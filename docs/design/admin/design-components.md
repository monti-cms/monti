# Monti 부품

> `@monti-cms/ui`가 내보내는 부품(`packages/ui/src/index.ts`)을 코드의 폴더 묶음대로 적는다. 토큰 값은 [design.md](design.md), 원칙과 Do/Don't는 [design-guidelines.md](design-guidelines.md)를 본다.

모든 공개 부품은 `className`과 `style`을 받지 않는다. 모양은 `variant` · `size` 같은 prop으로만 고른다.

이 문서의 px 값은 Tailwind 간격 단계(1 = 4px)를 옮긴 것이다. "안쪽 여백"은 padding, "사이"는 gap이다. 모서리 이름(`control`, `rounded-around-N`)은 [design.md의 모서리](design.md#모서리)를 따른다. 꺼진 버튼 · 컨트롤은 40%로 흐려진다. 꺼진 글 칸(Input · Textarea)은 값을 읽어야 하므로 흐리지 않고, 면을 `fill` 60%로 낮추고 글자를 `ink-soft`로 쓴다(두 화면 모두 대비 4.5 이상). 라벨은 그대로 둔다. 키보드 초점은 버튼과 컨트롤이 `focusRing`(1px `focus` 외곽선 + 3px 옅은 헤일로)으로, 입력칸이 `fieldFocus`(1px `focus` 테두리 + 같은 헤일로, 면은 쉴 때 색 그대로)로 그린다.

---

## 기초 부품 (`src/components/ui`)

shadcn/ui(base-nova, Base UI) 원본을 Monti 토큰으로 옮긴 부품이다.

### Button

누르면 일을 하는 버튼이다. 스토리: `button.stories.tsx`.

- `variant`는 다섯 가지다. `primary`는 먹색 채움에 굵은 글자, `brand`는 빨강 채움에 굵은 글자이고 `새 글` · `발행하기`에만 쓴다. `secondary`(기본)는 `fill` 채움, `quiet`는 투명 바탕에 흐린 글자이고 마우스를 올리면 본 글자가 된다. `danger`는 투명 바탕에 빨간 글자만 쓴다.
- 마우스 올림 · 누름 · 열린 메뉴는 다섯 가지 모두 `state-layer`로 그린다. `brand`만 `state-layer-dark`를 더해 어두워진다.
- `size`는 `2xs` 20px(`caption`), `xs` 24px(`caption`), `sm` 28px(`label`), `md` 32px(`control`, 기본)이다. 모서리는 `2xs`만 `mark`이고 나머지는 `control`이다.
- `2xs`는 16px 라벨 줄 안의 보조 단추(칸 이름 줄의 `추가` · 원문 단추)에만 쓴다. 보이는 높이는 20px이고, 누르는 영역은 `::after`로 위아래 3px씩 넓혀 26px다(아이콘만 있으면 사방으로 26px).
- `iconOnly`는 높이와 같은 정사각형 버튼이고, 이름은 `aria-label`로 준다. `secondary` 아이콘 버튼은 흐린 아이콘으로 선다.
- `loading`이면 앞에 14px 회전 표시가 서고 `aria-busy`로 눌리지 않는다. 흐리게 하지는 않는다.
- 좌우 안쪽 여백은 글자 쪽이 2xs 6 · xs 8 · sm 10 · md 12px이고 아이콘 쪽은 2px 좁다(`px-label-N`).

### Checkbox

여러 개 고르기와 표 줄 고르기에 쓴다. 스토리: `checkbox.stories.tsx`.

- 상자는 16px 정사각형이고 `rounded-mark` 모서리, 1.5px `line-strong` 테두리, 흰 판 바탕이다. 켜지거나 일부만 켜지면 `primary`로 차고 12px 체크 또는 빼기 표시가 선다.
- `label`을 주면 이름과 한 덩어리가 되어 이름을 눌러도 켜진다(사이 8px). `fullWidth`는 팝오버나 메뉴 줄 전체를 누르는 영역으로 넓힌다.
- `proposal`을 주면 제안한 상태가 빨갛게 서고 이름 옆에 한 고리, 줄 끝에 `거절 | 수락`이 선다(아래 제안). 오류(`aria-invalid`)면 다른 칸과 같은 오류 모양이다. 꺼진 상자는 `danger-soft`로 차고 테두리가 `danger-line`이 된다. 누르는 영역은 상자 둘레로 6px 더 넓다.
- `onToggle(checked, { shiftKey })`는 Shift를 누른 채 눌렀는지까지 알린다(표 · 격자의 구간 고르기). 이때 화면의 글자는 골라지지 않는다.

### ContextMenu · ContextMenuItem · ContextMenuSeparator

오른쪽 클릭으로 여는 메뉴다. 스토리: `context-menu.stories.tsx`.

- `trigger`에 요소 하나를 주면 래퍼 없이 그 요소가 트리거가 되므로 표 줄(`<tr>`)에도 달 수 있다. `disabled`로 잠시 끈다.
- 판과 항목의 모양은 아래 Menu와 같다. 항목은 `danger`(빨간 글자와 아이콘)와 `trail`(끝에 붙는 흐린 `caption` 글)을 받는다.

### Menu · MenuItem · MenuSeparator · Submenu

눌러서 여는 메뉴다. 스토리: `dropdown-menu.stories.tsx`.

- 판은 떠 있는 판(`popover`)이고 최소 폭 192px, 안쪽 여백 6px, 모서리 `rounded-around-1.5`, `shadow-float`이다. 트리거에서 6px 떨어져 서고 `align`(`start` 기본 · `center` · `end`)으로 맞춘다. 높이는 24rem(약 11줄)까지 자라고 넘치면 안에서 스크롤하며, 창 끝에서는 8px 떨어진다. Select와 ContextMenu의 판도 같다.
- 항목은 높이 34px, `control` 모서리, 좌우 안쪽 여백 10px이고 아이콘은 16px 흐린 색이다. 마우스나 키보드로 가리키면 `state-layer`로 짙어진다. `danger` 항목은 글자와 아이콘이 빨갛고, `trail`은 끝에 흐린 `caption`으로 선다.
- `MenuSeparator`는 1px `line-soft` 선이다. `Submenu`는 끝에 `›`가 붙은 항목이고, 가리키거나 →를 누르면 옆으로 열리며 첫 항목이 여는 항목과 나란히 선다.

### AiMark

Monti의 제안이 걸린 칸의 표시다. Monti가 손끝으로 그은 한 고리를 17×10px `brand` 색으로 그린다. 스토리: `ai-mark.stories.tsx`.

- 직접 놓지 않고 `Field` · `Checkbox` · `Switch`의 `proposal`로 세운다. 이름 오른쪽 4px, 세로 가운데에 선다.
- 나타날 때 0.7초에 걸쳐 손으로 긋듯 한 번 그어진다. 칸이 여럿이면 한꺼번에 긋고, 바뀐 값과 `거절 | 수락`은 기다리지 않고 바로 선다. 사라질 때는 바로 사라진다. 움직임 줄이기 설정에서는 다 그은 고리가 바로 선다.
- 화면 읽기 프로그램에는 컨트롤의 설명으로 `Monti가 제안한 값`이 읽힌다.
- 경로는 묶음의 `Monti-Ink`에서 `scripts/import-monti-motion.mjs`가 가져온다.

### Field

이름, 입력칸, 도움말을 세로로 묶는다(사이 6px). 스토리: `field.stories.tsx`.

- 이름은 `label` 단계 600, 도움말은 흐린 `caption`이다. `error`를 주면 도움말 대신 빨간 `caption` 오류 문구가 서고, 안의 입력칸이 `aria-invalid`가 되어 오류 모양(옅은 빨간 면 + `danger-line` 테두리 + 빨간 값 글자)으로 바뀐다.
- `proposal`을 주면 이름 오른쪽 4px에 한 고리(AiMark), 줄 끝에 `거절 | 수락`이 선다. 고리는 칸의 이름이 아니라 설명으로 읽힌다. `proposal.onOpen`을 주면 고리가 제안 창을 여는 24px 버튼(`요약 제안 보기`)이 된다. 올리면 회색 면 없이 고리가 0.45초 동안 처음부터 다시 그어진다.
- 안에는 Input, Textarea, Select, MultiSelect, SecretInput을 넣는다.
- `source`(번역 칸의 `FieldSource`)를 주면 이름 줄에서 이름과 고리 바로 뒤에 선다. 이름(`label`) 밖이라 눌러도 칸에 초점이 가지 않는다. 이름 줄은 `[이름] [고리] [바뀜] … [거절 | 수락] [trail]` 차례이고, 단추(20px `2xs`)가 서도 줄 높이는 16px 그대로다. `trail`에 버튼을 두면 `2xs`로 둔다. 숫자는 폭이 같은 숫자(`tabular-nums`)로 서고, 글자 수가 한도를 넘으면 `trailTone="danger"`로 빨갛게 세운다. 좁으면 이름만 말줄임되고 나머지는 한 줄에 그대로 선다.
- 안에 버튼이나 미디어 줄만 있으면 `htmlLabel={false}`를 준다. 모양은 같고, 가리킬 칸이 없는 `<label>` 대신 `<span>`으로 선다.
- `MultiSelect`의 입력칸은 고른 값이 있으면 폭 없는 커서 자리이고, 첫 글자를 치면 늘어난다. 칩이 줄을 꽉 채워도 빈 줄이 생기지 않는다.
- 칸 끝에 서는 아이콘(Select · 태그 칸의 `∨`, 날짜 칸의 달력, 비밀 값 칸의 눈, 검색 칸의 `×`)은 모두 흐린 `ink-soft`이고, 아이콘의 가운데가 칸 끝에서 16px(`sm`은 14px)에 선다.

### 제안 (`proposal` · `diff` · DiffAdded · DiffRemoved)

Monti가 고치자고 한 값을 칸 안에서 지금 값과 견주어 보이고, 이름 줄에서 바로 답하게 한다. 스토리: `proposal.stories.tsx`.

- 더하는 글(`DiffAdded`)은 `ai-fill` 면에 `ai-text` 글자, 지우는 글(`DiffRemoved`)은 `line-strong` 글자에 `ai-text` 취소선이다. 본문 · 칸 · 채팅 카드가 같은 모양을 쓴다(본문의 더하는 글만 면이 더 옅은 `ai-soft`이고, 제안 창이 보고 있는 동안 `ai-fill`이 된다).
- `거절 | 수락`은 `label` 단계 500이고 글자 끝이 칸 끝과 맞는다. 누르는 면만 4px 밖으로 나가고, 제안이 오가도 이름 줄의 높이는 같다.
- `Input` · `Textarea` · `Select`는 `diff`로 비교를 받고, 값은 제안한 값으로 받는다. 비교가 길면 칸이 줄을 늘려 지금 값과 제안한 값을 다 보인다. Input과 Textarea의 비교는 커서가 없는 동안만 보인다. 칸을 누르면 제안한 글에 커서가 서서 바로 고칠 수 있다.
- `MultiSelect`는 `added`(빨간 태그에 `+`)와 `removed`(흐린 태그에 취소선)를 받는다. 둘 다 지우기 버튼이 없다.
- `Switch` · `Checkbox`는 켜짐을 제안한 상태로 받아 빨갛게 선다(`tone-ai`). 꺼진 스위치는 `ai-fill` 트랙에 `brand` 손잡이다.
- `Radio`는 고르자고 한 쪽에 `proposed="to"`(빨강), 지금 고른 쪽에 `proposed="from"`(점이 남고 40%로 흐림)을 준다. `Monti가 제안한 값`이라는 설명은 고르자고 한 쪽에만 읽힌다.
- 파일은 `FileRow`의 `change`로 보인다.
- 비교를 만들고 저장하는 일은 쓰는 쪽이 한다. 답하거나 직접 고치면 쓰는 쪽이 `proposal`과 `diff`를 뗀다. 떼어도 칸은 새로 만들어지지 않아 쓰던 커서가 남는다.

### FieldSource

번역 칸의 원문 상태를 칸 이름 바로 뒤의 작은 글자 단추로 알린다. 확인하지 않은 칸(`unseen`)과 확인한 뒤 원문이 바뀐 칸(`outdated`)에만 서고, 확인한 칸에는 그리지 않는다. 컨트롤 아래에 원문 값을 미리 보이는 줄은 두지 않는다(칸과 같은 모양이 둘씩 겹치므로). 스토리: `field-source.stories.tsx`.

- 직접 놓지 않고 `Field`의 `source`나 `Switch`(`layout="row"`)의 `source`로 세운다. 이름(`label`) 밖에 서서 눌러도 칸에 초점이 가거나 스위치가 바뀌지 않는다.
- 단추는 바탕 없는 20px 글자 단추(`Button`의 `2xs`와 같은 단계: 좌우 6px, `mark` 모서리, `caption`, 누르는 영역은 위아래로 24px)다. `outdated`는 `status-changed` 600 `바뀜`, `unseen`은 흐린 500 `미확인`(가리키면 본 글자)이다. 카드가 열린 동안 `fill` 면이 깔린다(`미확인`은 본 글자가 된다). `name`을 주면 `요약 바뀜` · `요약 미확인`으로 읽힌다.
- 어느 단추를 눌러도 `SourceMargin`의 `바뀜` 카드 · `RemovedSourcePopover`와 같은 카드(`popover` 바탕에 `data-monti-surface="popover"`, 테두리 없음, `shadow-float`, 사방 16px 여백, `around-3` 모서리, 폭 352px)가 칸(`Field` · 스위치 한 줄) 전체에 붙어 왼쪽(`cardSide="left"` 기본, 아래 칸을 가리지 않음)에 열린다. 카드는 세 구역이고, 나눔 선 없이 12px 여백으로만 나뉜다. 카드 안에는 따로 채운 면(`fill` 상자)도 `이전 원문` · `현재 원문` 같은 줄 이름도 없다. 머리 제목, 원문 글, 비교가 모두 판 위에 바로 서서 판 가장자리에서 16px 줄을 같이 쓴다(Monti 제안 카드와 같은 문법). 판은 위아래 16px만 비우고, 좌우 16px은 머리 · 몸의 글 · 바닥이 저마다 둔다. 그래서 몸의 스크롤 칸은 판의 좌우 끝까지 닿고, 스크롤 막대가 글 위가 아니라 판의 오른쪽 끝에서 5px 떨어져 선다.
  - 머리: 한 줄(높이 24px, 좌우 16px)에 칸 이름(`control` 600 본 글자)과 상태 글(`caption` 600, `outdated`의 `status-changed` `원문이 바뀌었어요`), 끝의 `×`(24px `quiet`)가 선다. 상태 글의 색은 카드 부품의 `tone`(`neutral` 흐린 글자 · `changed` `status-changed` · `danger` `danger`)이 정한다. `×`는 아이콘 둘레 여백(4px)만큼 바깥으로 당겨, 그림이 판의 16px 줄과 바닥 `확인`의 오른쪽 끝에 맞는다. 이름과 상태가 카드의 이름이 된다. `unseen`은 칸 이름(`name`)만 제목으로 서고(`요약`), 상태 글은 이름이 없을 때만 흐린 `원문`으로 선다.
  - 몸: 높이 448px까지 자라고(판이 화면 끝에 닿으면 더 줄어든다) 넘치면 `ScrollArea`(`mark` 모서리)로 제 안에서 스크롤한다. 스크롤 막대는 위아래 4px만 비우고 몸의 끝까지 닿으며, 판의 오른쪽 16px 여백 안에 떠서 글을 덮지 않는다. 몸에는 따로 여백 상자 · 채운 면 · 선이 없다. `outdated`는 `diff`(`SourceDiff` · `SourceDiffTags` · `SourceDiffValue` · `SourceDiffMedia`)를 그대로 보인다. `unseen`은 원문 글(`children`, 또는 글인 `detail`)을 면 없이 판 위에 `body` 본 글자로, 글이 아닌 `detail`(`SourceTags` · `SourceMedia`)도 판 위에 그대로 둔다.
  - 바닥: 몸 아래 오른쪽 끝(좌우 16px, 위 2px)에 `extra`와 `확인`(`primary` `sm`)이 6px 사이로 선다. 설명 줄은 두지 않는다. `disabled`는 `확인`을 끈다.
- 카드가 열린 채 같은 칸 안의 입력칸을 눌러 번역을 써 넣어도 카드는 닫히지 않는다. 다른 곳을 누르거나 `Esc` · `×` · `확인`으로 닫는다.
- `확인`으로 단추가 사라지면 초점은 다음(없으면 앞) 칸의 원문 단추로, 그것도 없으면 같은 칸의 컨트롤로 간다.

### Input

한 줄 입력칸이다. 스토리: `input.stories.tsx`.

- 테두리 대신 `fill`로 채운 면이고, 초점 테두리가 들어갈 1px 투명 테두리를 둔다. 모서리는 `control`이다.
- `size`는 `sm` 28px(`label`, 좌우 안쪽 여백 10px)와 `md` 32px(`menu`, 좌우 12px, 기본)다.
- 마우스를 올리면 `state-layer`, 초점은 `fieldFocus`, 오류는 `fieldInvalid`로 그린다.

### Kbd

단축키 키캡이다. 키 하나에 하나씩 나란히 둔다. 스토리: `kbd.stories.tsx`.

- 높이와 최소 폭이 20px이고, `rounded-mark` 모서리에 `fill` 바탕, 고정폭 글꼴 `label` 단계의 흐린 글자다. 뒤집힌 판 안에서는 본 글자로 선다.

### MultiSelect

목록에서 여러 개를 고르는 태그 입력칸(Combobox)이다. 스토리: `multi-select.stories.tsx`.

- 고른 값은 입력칸 안에 태그로 쌓인다. 같은 입력칸에서 바로 쳐서 목록을 거르고, `onCreateOption`이 있으면 목록에 없는 값을 새로 만든다. 펼친 목록의 항목은 16px 체크 상자가 달린 34px 줄이다.
- 태그가 한 줄이면 입력칸 높이는 다른 입력칸과 같은 32 · 28px다. 입력칸 가장자리와 태그 사이, 태그끼리 사이는 1px 테두리 + 안쪽 여백으로 같게 맞춘다(md 1 + 5 = 6px, sm 1 + 3 = 4px).
- 태그는 흰 판 색(`block`)이고, 모서리는 `rounded-inside-1.5`(sm은 `rounded-inside-1`)라 입력칸 모서리와 중심이 같다. 칸은 글을 쓰는 동안에도 제 면을 지키므로 태그가 묻히지 않는다.
- 오류는 `fieldGroupInvalid`로 입력칸 전체가 오류 모양이 되고 치는 글자가 빨개진다. 태그는 제 색을 지킨다. 꺼지면 태그의 지우기 버튼이 사라진다.

### Popover · PopoverItem

입력칸 한두 개로 끝나는 짧은 편집(링크 넣기 등)에 쓴다. 스토리: `popover.stories.tsx`.

- 떠 있는 판이고 최소 폭 240px, 안쪽 여백 12px, 모서리 `rounded-around-3`, `shadow-float`이며 높이는 24rem까지 자란다. `title`은 `body` 600으로 서고 팝오버의 이름이 된다. Escape나 바깥 클릭으로 닫힌다.
- `side`는 여는 버튼의 어느 쪽에 설지(`bottom` 기본 · `top` · `left` · `right`), `align`은 그 변의 어디에 붙을지다. 자리가 모자라면 반대쪽으로 넘어간다.
- 열리면 첫 칸이 초점을 받는다. `PopoverItem`을 늘어놓은 판은 `initialFocus="popup"`으로 연다: 눌러서 열면 초점이 판에 머물러 첫 항목에 초점 테두리가 서지 않고, 키보드로 열면 첫 항목으로 간다.
- `PopoverItem`은 팝오버 안에서 메뉴 항목처럼 쓰는 줄(34px, `control` 모서리)이다. 가리키면 `state-layer`로 짙어지고, `selected`면 `fill` 바탕에 600 글자다.

### Radio · RadioGroup

여럿 가운데 하나를 고른다. 스토리: `radio-group.stories.tsx`.

- 18px 참 원에 1.5px `line-strong` 테두리다. 켜지면 테두리가 `primary`가 되고 가운데 8px `primary` 점이 선다. 제안은 `proposed`로 보인다.
- 늘 이름과 함께 선다. `RadioGroup`은 항목을 세로로 10px 사이에 쌓는다. 오류는 다른 칸과 같은 오류 모양이다(고르지 않은 동그라미는 `danger-soft` 면 + `danger-line` 테두리).

### ScrollArea

브라우저 스크롤바를 숨기고, 둥근 판과 겹치지 않는 떠 있는 스크롤바를 그린다. 스토리: `scroll-area.stories.tsx`.

- 스크롤바는 두께 4px 막대가 칸 끝에서 5px 떨어져 서고, 스크롤하거나 가리킬 때만 보인다. `horizontal`이면 가로 스크롤바도 선다.
- 초점 고리(2px, 칸 안쪽)는 키보드로 들어왔을 때만 선다. 글을 누른 뒤 방향키로 스크롤하는 동안에는 서지 않는다.
- 스크롤바의 길은 기본으로 위아래(가로는 좌우) 4px만 비우고 칸 끝까지 닿는다. 평평한 칸(`SourceSplit`의 두 칸 · `FloatingPanel` 본문)이나 떠 있는 카드 안(원문 카드)에 쓴다.
- `layout="page"`는 PageShell 본문용이다. 좌우 안쪽 여백 24px, 사이 12px, 첫 줄 위 16px를 두고, 24px 모서리 판 바로 안이라 스크롤바 길이 위아래(가로는 좌우) 12px을 비워 판 모서리를 피한다.
- 판은 `block` 모서리로 잘린다(`corner`). 안의 `mark` 모서리 표시 · 칩 · 그림이 가장자리에 바로 붙으면(원문 카드의 몸) `mark`로 그 모서리를 지키고, 이미 잘린 틀 안의 평평한 칸(`SourceSplit`의 두 칸)은 `none`으로 모서리를 깎지 않는다.
- 끝을 흐리지 않는다. 글은 판의 가장자리에서 그대로 잘리고, 더 있다는 것은 떠 있는 스크롤바가 알린다.
- 글과 함께 스크롤되고 잘리는 층(`scroll-area-layer`)이 안에 있다. 글의 한 자리에 붙는 [Anchored](#anchored)가 여기에 선다.

### Select

목록에서 하나를 고르는 선택칸이다. 스토리: `select.stories.tsx`.

- `options`(`value` · `label` · 접힌 선택칸에만 보일 `displayLabel`)로 쓴다. 접힌 선택칸은 Input과 크기 · 면 · 상태가 같고, 끝에 16px 흐린 아래 화살표(chevron)가 선다.
- 펼친 판은 Menu와 같은 떠 있는 판이고 폭은 선택칸과 같다(최소 180px). 고른 항목 끝에 14px 체크가 선다.
- `invalid`면 오류 모양이다. `size`, `disabled`, `placeholder`도 받는다.

### Switch

바로 켜고 끄는 설정이다. 스토리: `switch.stories.tsx`.

- 트랙은 36×20 참 원 모양이고 손잡이(thumb)는 16px다. 꺼지면 `fill-hover` 트랙에 `thumb` 손잡이, 켜지면 `primary` 트랙에 `on-primary` 손잡이가 선다. `proposal`을 주면 제안한 상태가 빨갛게 선다.
- 오류는 다른 칸과 같은 오류 모양이다(꺼진 막대는 `danger-soft` 면 + `danger-line` 테두리). 누르는 영역은 위아래로 8px 더 넓다. 움직임 줄이기 설정에서는 손잡이가 미끄러지지 않는다.
- `layout="row"`는 설정 한 줄이다: `[이름] [고리] [원문 단추] … [거절 | 수락] [스위치]`. 이름은 칸의 라벨과 같은 `label` 600이고 눌러도 켜진다. 스위치와 `source`(FieldSource)는 이름 밖에 서고, 줄 높이는 제안 · 원문 단추(20px)가 있어도 스위치 높이(20px) 그대로다. 좁으면 이름만 말줄임된다.

### Table · TableHeader · TableBody · TableFooter · TableRow · TableHead · TableCell · TableCaption

목록 화면의 표다. 스토리: `table.stories.tsx`.

- 줄 사이에 선도 줄무늬도 없다. 가리킨 줄은 `row-hover`, 고른 줄(`selected`)과 끌어 놓을 줄(`dropTarget`)은 `row-selected`로 칠하고, 이어서 고른 줄은 모서리를 이어 붙인다. 끄는 중인 줄(`dragging`)은 40%로 흐려지고, `TableBody`가 `aria-busy`면 표 전체가 60%로 흐려진다.
- 머리는 위에 붙어 서고(`sticky`), 흰 판 바탕에 `line` 밑줄, 높이 36px, `caption` 600 흐린 글자다. 머리 밑줄과 첫 줄 사이는 4px 띄운다. 셀은 높이 40px에 좌우 안쪽 여백 12px(첫 셀 앞 · 끝 셀 뒤는 10px)이고, 줄 양 끝 모서리는 `control`이다.
- 셀 배치는 `align`(`start` · `end`), `compact`(체크 상자나 아이콘만 든 셀), `grow`(남는 폭을 차지하는 제목, 넘치면 말줄임)로 정한다.
- `layout="fixed"`면 `TableHead`의 `widthPercent`로 폭을 나눈다. `onResize`를 주면 머리 오른쪽에 24px 폭의 열 너비 핸들이 서서 끌거나 ← →(16px씩)로 옆 열과 폭을 나누고, Home이나 두 번 누르기로 기본값으로 돌린다. 쉴 때는 셀 사이에 14px × 1px `line` 세로선이 서고, 가리키면 `line-strong`, 초점이 닿거나 끌면 `primary`로 굵어진다. `onResize`가 없는 셀 사이에도 같은 선이 서지만, `compact` 셀 옆에는 서지 않는다. `interactive`는 필터 · 정렬 버튼이 든 머리 셀이다. 좁으면 버튼이 셀 폭까지 줄며 글자만 말줄임되고, 초점 고리는 잘리지 않는다.
- 키보드 초점은 붙어 있는 머리에 가리지 않는다. 줄 안의 링크 · 버튼 · 체크 상자는 위로 44px을 남기고 스크롤된다.
- `TableSpacerRow`(`height` · `colSpan`)는 가상 스크롤에서 그리지 않은 줄들의 자리를 지키는 빈 줄이다. 가리켜도 칠해지지 않는다. 격자에서는 `VirtualRows`(`before` · `after`)가 같은 일을 한다.
- `TableGroupRow`(`colSpan`)는 `TableBody`를 여럿 두어 줄을 묶을 때 묶음마다 맨 위에 서는 이름 줄이다(`고정됨` · `기타`). 높이 36px, 흐린 `label` 글자이고, 가리켜도 칠해지지 않는다.

### Tabs · TabList · Tab · TabPanel

설정 하위 화면 같은 탭이다. 스토리: `tabs.stories.tsx`.

- 탭은 높이 32px, `control` 모서리, 좌우 안쪽 여백 12px, `control` 단계 500 흐린 글자다. 가리키면 `state-layer`, 고르면 `fill` 바탕에 600 본 글자가 된다. 밑줄은 없다.
- `count`를 주면 이름 옆에 흐린 `caption` 숫자가 선다. `TabList`는 탭을 4px 사이로 줄 바꿈하며 놓고, `Tabs`는 목록과 패널 사이를 16px 둔다.

### Textarea

여러 줄 입력칸이다. 스토리: `textarea.stories.tsx`.

- `variant="filled"`(기본)는 Input과 같은 면과 상태이고, 최소 높이 84px, 안쪽 여백 좌우 14 · 위아래 10px, `body` 단계다. 내용만큼 자라고 크기 조절 손잡이는 없다.
- `variant="title"`은 본문 제목 입력이다. 면 없이 `prose-h1` 단계로 선다.

---

## Monti 기초 부품 (`src/primitives`)

기초 부품 위에 지은 Monti 전용 부품이다.

### MontiLogo · MontiEyes

`MontiLogo`는 마스코트 전신의 멈춘 그림이고, `MontiEyes`는 빨간 배지 위의 두 눈이다. 몸과 배지는 `brand`, 손끝과 쓱쓱이 그은 선은 `brand-tip`을 따라 사이트 색과 함께 바뀐다. 손끝은 두 테마 모두 검은색이다. 스토리: `brand.stories.tsx`.

- 그림은 Monti 모션 묶음의 멈춘 그림(still SVG)에서 `scripts/import-monti-motion.mjs`가 만든 `src/assets/monti-stills.json`을 쓴다. 전신 `working`만은 묶음의 그림이 눈을 깜빡이는 장면이라, 움직임의 131번째 장면(눈을 뜨고 고리를 다 그은 때)에서 옮긴다. 새 묶음이 오면 이 스크립트로 다시 가져온다.
- `state`로 자세를 고른다. 전신은 `idle` · `working` · `result` · `done` · `problem` · `empty` · `search` · `dizzy` · `puddle`, 눈 배지는 앞의 다섯이다.
- `size`는 높이로 `sm` 20 · `md` 28 · `lg` 48 · `xl` 56 · `2xl` 145px이다. 전신은 평소 자세의 몸 높이를 맞추고, 자리는 그 상태의 움직임이 지나가는 범위만큼 잡는다(녹은 웅덩이는 넓고 낮다). 발 아래 선은 모든 자세에서 같은 높이이고, `working`만 그은 선만큼 더 내려간다.
- `label`을 주면 그림으로 읽히고, 없으면 장식으로 숨는다.

### Chip

값 하나를 담은 칩이다(보내기 칸에 붙인 것 등). 스토리: `chip.stories.tsx`.

- 최소 높이 28px, `control` 모서리, `fill` 바탕이고 안쪽 여백은 글자 쪽 10 · 아이콘 쪽 8 · 지우기 버튼 쪽 6px, 글자는 `label` 단계다. 테두리는 없다.
- `icon`은 앞에 14px로 서서 무엇을 가리키는 칩인지 알린다. `onRemove`를 주면 끝에 16px 지우기 버튼(`rounded-mark`, 누르는 영역 6px 더 넓게)이 선다.
- 글은 기본으로 줄을 바꿔 감싸고, 폭을 제한한 자리에서는 이름을 말줄임한다.

### FileRow

칸에 넣은 파일 한 줄이다. 스토리: `file-row.stories.tsx`.

- `fill` 바탕에 모서리 `rounded-around-2`, 안쪽 여백 8px(1px 투명 테두리 포함)다. 앞에 40px 상자(이미지면 그림, 아니면 14px 파일 아이콘), 이름(`menu`, 말줄임), `onRemove`가 있으면 28px 지우기 버튼이 선다.
- 아이콘 상자 바탕은 줄 글자색의 10%라 어느 줄 위에서도 보인다.
- `change="added"`면 `ai-fill` 바탕에 빨간 이름과 그 앞의 `+`, `removed`면 반쯤 옅은 바탕에 취소선을 그은 이름이고 그림은 40%로 흐려진다.
- 아직 파일이 없는 칸은 `FileSlot`이다. 틀(높이 56px · 모서리 · `fill` 바탕)이 같아 파일을 골라도 칸의 크기가 그대로다. 40px 상자에 14px 아이콘(고를 수 있으면 `+`, 아니면 파일), 옆에 흐린 글자가 선다. `onPick`이 있으면 칸 전체가 버튼이고, 없으면 40%로 흐려진 누를 수 없는 칸이다. `invalid`면 다른 칸과 같은 오류 모양(`fieldInvalid`)이 선다.

### Icon

Lucide 아이콘을 한 굵기(1.75)와 세 크기(`sm` 14 · `md` 16 · `lg` 20px)로 그린다. 늘 장식(`aria-hidden`)이다. `soft`면 옆 글자보다 흐린 `ink-soft`로 그린다. 스토리: `icon.stories.tsx`.

### Badge · CountBadge · FieldAffix · IconHint

이름 옆의 작은 표시다. 스토리: `badge.stories.tsx`.

- `Badge`는 한두 낱말의 상태 말(`원문 바뀜`)이다. 언어 코드에는 쓰지 않는다. `fill` 바탕에 `control` 모서리, `caption` 500 글자, 좌우 안쪽 여백 6px이고 좁은 자리에서도 줄지 않는다. `tone="warning"`이면 글자가 `status-changed`, 기본은 흐린 글자다.
- `CountBadge`는 참 원 모양의 개수, `FieldAffix`는 입력칸 옆에 같은 높이(32px)로 붙는 고정 글자(`.png`)다.
- `IconHint`는 이름 옆에 글자·바탕 없이 붙는 옅은 12px 상태 아이콘(`Lock` 등)이다. 가리키거나 키보드 초점이 닿으면 `Tooltip`으로 이유를 알리고 접근성 이름(`role="img"`, `aria-label`)을 제공한다.

### LocaleBadge

번역이 없는 글의 제목 옆에서 원문 언어를 알리는 코드(`ko`)다. 적힌 그대로의 고정폭 `caption` 흐린 글자이고 바탕이나 상자가 없다. 스토리: `locale-badge.stories.tsx`.

### MontiMotion · ThinkingIndicator

상태에 따라 움직이는 Monti(Lottie)다. 스토리: `monti-motion.stories.tsx`.

- `MontiMotion`의 `variant`는 `logo`(마스코트 전신)와 `eyes`(눈 배지)다. `state`는 MontiLogo · MontiEyes와 같은 이름이다. `result` · `done`은 한 번 재생한 뒤 `onComplete`를 부르고, 나머지는 되풀이한다. 불러오는 동안과 움직임 줄이기 설정에서는 같은 자리에 그 상태의 멈춘 그림이 선다.
- 쓰는 곳: 상태 줄 버튼은 눈 배지, Monti 창의 빈 대화는 전신 `idle`, 빈 화면은 빈 목록 `empty` · 검색 결과 없음 `search` · 없는 글 `dizzy` · 불러오기 오류 `problem` · 준비 중 `puddle`이다.
- `ThinkingIndicator`는 AI가 일하는 동안의 칩이다. `fill` 바탕, `control` 모서리, 안쪽 여백 앞 8 · 뒤 10px에 28×19 움직이는 눈과 `caption` 글이 선다. 글이 없으면 화면 읽기 프로그램에만 `생각하는 중`이 읽힌다. 한 대화에 하나만 서고, 첫 일을 시작하면 같은 자리에서 그 일의 줄(TraceLine `running`)로 바뀐다.

### ActionInput

칸 안 오른쪽에 아이콘 버튼 하나가 서는 입력칸이다(주소 칸의 `제목으로 만들기`). 스토리: `input.stories.tsx`의 `칸 안 버튼`.

- `SecretInput`과 같은 `InputGroup`이다: 바깥 칸이 `fill` 면과 초점 고리(`fieldGroupFocus`)를 맡고, 버튼은 24px `quiet` 아이콘 버튼으로 아이콘 가운데가 칸 오른쪽 끝에서 16px에 선다. 크기 · 오류 · 꺼짐은 Input과 같다.
- `action`은 `{ icon, label, onClick, disabled? }`다. `label`이 버튼의 접근성 이름이자 가리키면 뜨는 말풍선이다.
- `ref`는 안의 `<input>`을 가리킨다(`select()` 등). 버튼만 꺼지면(`action.disabled`) 버튼만 40%로 흐려지고 칸은 그대로 쓸 수 있다. 칸이 꺼지면 칸은 Input과 같은 모양이 되고 안의 버튼은 40%로 흐려진 채 눌리지 않는다.

### SecretInput

비밀번호와 API 키 입력칸이다. 값을 가리고, 입력칸 안 오른쪽의 24px 보기 버튼으로 잠깐 드러낸다. 버튼의 접근성 이름은 가려져 있으면 `showLabel`(`값 보기`), 드러나 있으면 `hideLabel`(`값 숨기기`)이다. 초점 고리는 바깥 입력칸 하나만 그리고, 크기와 상태는 Input과 같다. 스토리: `secret-input.stories.tsx`.

### SegmentedControl

2~4개의 서로 배타적인 보기 전환(`목록 | 시트`, 화면 모드)이다. 스토리: `segmented-control.stories.tsx`.

- 높이는 옆 버튼과 같은 32px다. 바깥 트랙은 `fill` 바탕, `control` 모서리, 안쪽 여백 3px이고 항목 사이는 2px다. 고른 항목은 흰 판(`block`) 바탕에 굵은 본 글자로 서고, 모서리는 `rounded-inside-0.75`다. 가리키거나 누르면 그 항목에 `state-layer`가 덮인다.
- `iconOnly`면 항목 폭이 30px이고 이름은 `ariaLabel`로 준다. `fullWidth`면 부모 폭을 고르게 나눈다. 화살표 키로 옮겨 다니며, `aria-label`은 꼭 준다.

### SourceDiff

확인한 뒤 원문 글이 어떻게 바뀌었는지 보인다. 부르는 쪽이 만든 조각(`parts`)을 받는다. 스토리: `source-diff.stories.tsx`.

- 면 · 테두리 · 나눔 선 · 줄 이름 없이 카드 판 위에 바로 선다(Monti 제안 비교와 같은 문법). 일부만 바뀌면 한 문단(`body`) 안에 그대로인 글, 지운 글, 더한 글을 차례대로 섞는다.
- 지운 글은 `<del>`이고 `danger-soft` 면(`mark` 모서리, 좌우 4px)에 `danger` 글자와 취소선이며 테두리가 없다. 더한 글은 `<ins>`이고 `fill-hover` 면(`mark` 모서리, 좌우 4px)에 굵은 본 글자이며 밑줄이 없다. 줄을 넘기면 면이 줄마다 닫힌다(`box-decoration-clone`).
- 남는 글 없이 통째로 바뀐 비교(`removed`와 `added`만 있을 때)는 한 문단에 섞으면 두 글이 뒤엉키므로, 위 문단에 지운 글(`danger` 취소선, 면 없음), 6px 아래 문단에 새 글(굵은 본 글자, 면 없음)을 쌓는다.
- `SourceDiffMark`는 지운 조각이나 더한 조각 하나다. 글자 크기를 스스로 정하지 않아 제목 · 본문처럼 다른 글 속에 그대로 섞는다.
- Monti의 제안 표시(`DiffAdded` · `DiffRemoved`, `ai-*` 색)와 섞지 않는다.

### SourceDiffTags · SourceDiffValue · SourceDiffMedia · SourceTags · SourceMedia

글이 아닌 원문 값의 비교(`바뀜` 카드)와 미리보기(`미확인` 카드)다. `SourceDiff`와 같은 색만 쓰고, 면 상자 · 줄 이름 · 테두리 · 나눔 선 · `+` `−` · `→` 표시는 두지 않는다. 모두 카드 판 위에 바로 선다. 값은 `key`로 이전과 지금을 맞춘다. 스토리: `source-diff-values.stories.tsx`.

- 이전과 지금을 두 줄로 나누지 않고 한 묶음에 섞는다(Monti 제안의 `MultiSelect` · `FileRow`와 같다). 지금 원문의 차례를 따르고, 지운 값은 이전에 놓였던 자리에 끼우며 같은 자리에서 바뀌면 지운 값이 더한 값 앞에 선다. 값마다 한 번만 선다.
- `SourceDiffTags`(태그 · 여러 참조): 칩 하나의 묶음이다. 칩은 테두리 없는 26px(`caption`, 좌우 8px, `mark` 모서리)이고 6px 사이로 줄을 바꿔 쌓인다. 남은 값은 `fill` 면에 흐린 글자로 60% 흐려 바뀐 값이 먼저 보인다. 지운 값은 `danger-soft` 면에 `danger` 취소선, 더한 값은 `fill-hover` 면에 굵은 본 글자다. 값이 하나도 없으면 흐린 `empty`(기본 `없음`)가 선다.
- `SourceDiffValue`(참/거짓 · 선택 · 날짜 · 숫자): 판 위 한 줄에 이전 `<del>`(`danger-soft` 면, `mark` 모서리, 좌우 6 · 위아래 2px, 취소선)과 지금 `<ins>`(`fill-hover` 면, 굵은 본 글자)가 6px 사이로 나란히 선다. 화살표는 두지 않는다. `numeric`이면 `tabular-nums`다.
- `SourceDiffMedia`: 미디어 줄 하나의 묶음이고 줄은 8px 사이로 쌓인다. 줄마다 32px 그림(`mark` 모서리, 그림이 없으면 파일 아이콘)과 한 줄로 말줄임한 이름이 선다. 지운 것은 그림 40%에 `danger` 취소선 이름, 더한 것은 굵은 본 글자 이름, 남은 것은 흐린 글자 이름이다.
- `SourceTags` · `SourceMedia`(`미확인` 카드의 `detail`): 따로 안쪽 여백 없이 판 위에 `fill` 면 칩 · 32px 그림과 이름 줄로 원문 값을 보인다.

### ButtonLink

버튼 모양의 링크다. 빈 상태에서 다른 화면으로 보낼 때처럼 누르면 주소가 바뀌는 일에 쓰고, 그 자리에서 하는 일은 `Button`을 쓴다. 모양(`variant` · `size` · `iconOnly`)은 `Button`과 같다. 스토리: `button-link.stories.tsx`.

### SplitButton

기본 실행과 다른 방법 메뉴를 한 덩어리로 묶은 브랜드 버튼(`발행하기 | ∨`)이다. 스토리: `split-button.stories.tsx`.

- 왼쪽을 누르면 바로 실행되고, 오른쪽 아래 화살표는 끝에 맞춘 메뉴를 연다(`menuLabel`이 이름). 둘 사이에 `on-brand` 30% 세로 선이 위아래 8px를 비우고 선다.
- `size`는 `sm`과 `md`(기본)다.

### StatusDot

글의 발행 상태를 10px 표시와 흐린 `label` 글자로 알린다. 스토리: `status-dot.stories.tsx`.

- `published`는 초록 점, `changed`는 주황 점, `draft`는 빈 원, `untranslated`는 가로선이다. 글자는 늘 흐린 색이고 색은 표시에만 있다. `label`로 글자를 바꾼다.

---

## 조합 부품 (`src/patterns`)

### 화면 골격

#### WorkspaceShell

관리 화면의 맨 바깥 틀이다. 화면 높이 전체를 `frame` 바탕(`data-monti-surface="frame"`)으로 채운다. 왼쪽에 `sidebar`, 오른쪽에 작업 칸(본문과 상태 줄)이 선다. 스토리: `workspace-shell.stories.tsx`, `screens.stories.tsx`.

- `floatingPanel`(Monti 창 · 상태 줄 팝업)은 작업 칸 안 오른쪽 아래(끝에서 20px, 아래에서 44px, 높이 최대 640px)에 하나만 뜨고, 화면을 옮겨도 같은 자리에 남는다. 작업 칸 안에만 서므로 좁은 창에서도 사이드바를 덮지 않는다.
- `offsetSidePanel`이면 오른쪽 상세 패널(340px)의 왼쪽 옆(끝에서 360px)으로 비켜 선다. 창 너비가 아니라 작업 칸의 너비를 보며, 두 창이 나란히 못 서는 768px 미만에서는 비키지 않는다.
- `offsetFloatingBar`면 일괄 작업 막대(BulkActionBar)의 8px 위(아래에서 108px)로 올라선다. 움직임 줄이기 설정에서는 바로 옮긴다.

#### PageShell

목록 · 미디어 · 휴지통 · 도구 · 설정 화면의 공통 뼈대다. 스토리: `page-shell.stories.tsx`.

- 왼쪽에 `sidebar`, 가운데에 흰 판(`block`, `rounded-block`, 그림자 없음, 틀과 8px 사이), 판 아래 틀 위에 `statusBar`가 선다. 판 안은 ScrollArea(`layout="page"`)이고 `header` · `tabs` · 본문이 차례로 쌓인다.
- `width`는 `full`(목록 · 미디어 · 휴지통 · 도구 등 표·격자 화면)과 `content`(설정 등 폼·구조 화면)다. `content` 화면에서도 `PageHeader`(우측 `되돌리기` · `저장` 등)와 탭 줄 · 탭 하단 구분선은 다른 화면(`글` · `미디어` · `도구`)과 똑같이 흰 판 전체 폭(`px-6` 패딩 유지, 음수 마진으로 패딩을 침범하지 않음)을 채워 우측 상단 버튼이 판 오른쪽 끝에 서게 하고, 본문(`page-shell-body`)만 흰 판 왼쪽 기준선 `px-6`에서 시작하는 최대 `880px`(`max-w-220`) 열로 제한한다. 오른쪽 `sidePanel`이 열리면 메인 판의 남는 폭 안에서 헤더·탭·본문이 자연스럽게 맞춰져 `FloatingPanel`과 `8px`(`gap-2`) 간격으로 바로 붙어 선다.
- `floatingBar`(BulkActionBar)는 판 아래 가운데에서 16px 위에 뜨고, 떠 있는 동안 본문 아래 여백이 24px에서 80px로 늘어 마지막 줄을 가리지 않는다. `toast`는 그 위에 뜨고, 막대가 있으면 72px, 없으면 16px 위에 선다. `sidePanel`은 판 오른쪽에 서고, `1024px` 미만에서는 판 위로 겹쳐 그림자(`shadow-float`)와 둥근 모서리로 구분되며 가려진 본문(`main`)은 `inert`로 초점에서 빠진다. 설정 화면의 기존 필드 편집 패널(`FieldEditPanel`)은 변경을 통합 초안에 실시간 반영하므로 `1024px` 미만에서 패널을 닫아도(`×` · `Escape`) 입력이 그대로 보존되며 닫은 뒤 상단 헤더의 `저장`으로 이어서 저장한다. 닫을 수 없는 옆 패널(`sidePanelBeside`)은 좁은 창에서도 본문 옆에 선다.

#### PageHeader · HeaderCrumbButton

화면 맨 위 한 줄이다. 구분선 없이 여백과 글자 위계로 본문과 나눈다. 스토리: `page-shell.stories.tsx`(HeaderCrumbButton은 따로 스토리가 없다).

- `title`은 `title` 단계로 서고, `meta`는 제목 옆 흐린 `heading` 500 숫자다. `actions`는 오른쪽 도구와 주 버튼이다. 좁아지면 줄을 바꾼다.
- `HeaderCrumbButton`은 머리 안 브레드크럼 버튼이고 높이 28px, `title` 단계다. `variant="crumb"`은 상위 경로(흐린 600 글자, 가리키면 `state-layer`), `variant="title"`은 지금 제목이나 폴더 드롭다운(굵은 본 글자, 바탕 없음)이다. `flushStart`는 맨 앞 안쪽 여백을 없애 본문 시작선과 맞춘다.

#### PageSection

설정 · 도구 화면에서 항목을 제목(`heading`, 14px Bold)과 함께 묶는 구역이다. 기본 `layout="stack"`은 제목 아래 12px로 본문을 쌓고, `layout="split"`은 `컬렉션` 레일과 같은 왼쪽 `168px` 열에 구역 제목을 두고 오른쪽 열에 컨트롤·목록을 나란히 배치한다(좁은 폭에서는 자연스럽게 위아래로 접히며, 구역 사이는 열 전체 폭의 얇은 가로 구분선으로 나눈다). 구역 안의 목록 행·읽기 전용 값은 `body`(14px)가 아니라 `control`/`menu`(13px)를 써서 구역 제목보다 크지 않게 유지한다. 선택적 `actions`를 넘기면 오른쪽 끝에 버튼·도구(플러그인 설정 탭의 `되돌리기` · `저장` 등)를 배치한다. 스토리: `page-shell.stories.tsx`.

#### Sidebar · SidebarGroup · SidebarItem

왼쪽 고정 패널이다. 틀 위에 서므로 그림자와 테두리가 없다. 스토리: `sidebar.stories.tsx`.

- 폭은 240px이고, 접으면 아이콘만 남은 64px가 된다. 머리(32px)에는 브랜드 마크, 사이트 이름(`heading-lg`), `PanelLeft` 접기 버튼(툴팁으로 이름)이 서고, 접히면 접기 버튼만 남는다.
- 본문의 묶음 사이는 20px다. `footer`는 맨 아래에 서고, 마지막 항목이 오른쪽 상태 줄과 같은 높이에 온다. 화면 모드 전환은 설정 화면이 생기기 전까지 이 `footer`에 둔다.
- `SidebarItem`은 높이 32px, `control` 모서리, 좌우 안쪽 여백 10px, 14px 아이콘, `menu` 단계 500 흐린 글자다. 지금 보는 항목(`active`)은 `selected` 바탕에 600 본 글자로 서고 `aria-current="page"`를 단다. `count`는 흐린 `caption` 숫자다. 사이드바가 접히면 가리킬 때 이름과 개수가 오른쪽 툴팁으로 뜬다. `SidebarGroup`은 항목을 2px 사이로 쌓는다.

#### StatusBar · StatusBarButton

흰 판 아래 틀 위에 앱 공통으로 서는 40px 상태 줄과 규격화된 팝업 런처 단추다. 스토리: `status-bar.stories.tsx`, `page-shell.stories.tsx`.

- 왼쪽 묶음(`start`)에는 다국어 콘텐츠 언어 메뉴(`LocaleMenu`)와 편집 화면의 현재 글 발행 상태(`StatusDot` 또는 발행 시각)가 서고, 오른쪽 묶음(`plugins`)에는 플러그인 단추들(`StatusBarButton`, 좌우로 끌어 놓아 순서를 바꿀 수 있으며 브라우저에 기억됨), `"확인할 일 N"` 단추(`StatusBarButton`), 그리고 앞 항목이 있을 때 1×16px `line` 세로 구분선 뒤 맨 오른쪽 끝 `assistant`(`MontiLauncher`)가 고정으로 선다. 글자는 흐린 `label` 단계다. 쪽 번호는 두지 않는다. 긴 목록은 본문 끝의 `LoadMore`(`더 보기`)로 이어 부른다.
- `StatusBarButton`은 `MontiLauncher`와 같은 32px(`h-8`) 투명 바탕 `state-layer` 단추다: 선택적 14px 아이콘, 줄바꿈 없는 이름, 선택적 개수/경고 배지가 나란히 서고 팝업이 열려 있는 동안(`active`) `selected` 바탕과 `aria-pressed="true"`를 단다.
- 상태 줄 단추가 여는 팝업은 우하단 상태 줄 바로 위(`bottom-11`)에 `FloatingPanel surface="floating"` 틀 하나로 통일한다(한 번에 하나만 열리며, 오른쪽 상세 패널과 일괄 작업 막대를 비켜 서는 규칙은 WorkspaceShell을 따른다. 내용이 짧으면 내용 높이에 맞춰 아담하게 서고 길면 최대 `min(640px, calc(100% - 5.5rem))` 안에서 스크롤한다).

#### EditorTopbar

편집 화면(`EditorShell`) 판의 좌상단 · 우상단 모서리 위에 떠서 서는 막대다. 가로 띠로 본문을 잘라먹지 않고 가운데를 비워 두어(`pointer-events-none`) 도화지가 흰 판 맨 위(`top: 0`)까지 올라온다. 판 가장자리에서 8px 안쪽에 `rounded-around-1`(안쪽 32px 컨트롤 + 사방 4px 여백) 묶음 둘이 서며, 왼쪽 묶음에는 돌아가기 버튼(`ChevronLeft` 32px 투명 아이콘 버튼, 이름 `글 목록`) 하나만 40×40 정사각으로 서고(글 제목은 본문에, 발행 상태·발행 시각은 하단 `StatusBar` 왼쪽에 둔다) 오른쪽 묶음에는 `actions`가 선다. 스크롤 맨 위에서는 바탕과 그림자 없이 평평하게 놓이고, 안쪽 스크롤이 내려가면 불투명 캡슐(`popover` 바탕 + `shadow-float`, `data-monti-surface="popover"`)로 떠오른다(`floating` prop으로 단독 제어 가능). 막대는 컨테이너(`@container`)라 안의 것이 폭에 따라 모양을 바꿀 수 있다. `EditorTopbarButton`은 아이콘과 이름이 나란한 `secondary` 버튼이고, 판이 1024px보다 좁으면 본문 글자에 닿지 않게 32px 아이콘 버튼이 되어 이름을 툴팁으로 보인다. 스토리: `editor-topbar.stories.tsx`.

`EditorShell`의 `sidePanel`은 판 줄이 1024px보다 좁아지면 판 위로 겹쳐 뜬다. 패널에서 고른 것을 판에 펼쳐 둘을 함께 봐야 하는 화면(발행 이력)은 `sidePanelBeside`로 늘 판 옆에 세운다(판 줄이 768px보다 좁아지면 줄의 3분의 1까지 줄어든다). 스토리: `editor-shell.stories.tsx`.

#### FloatingPanel

편집 · 미디어 화면 옆에 서는 둥근 패널이다. 스토리: `floating-panel.stories.tsx`.

- `surface="inset"`(기본)은 흰 판, `rounded-block`, 그림자 없음이고 글 설정과 파일 상세에 쓴다. `surface="floating"`은 틀 바탕, `shadow-float`, 모서리 `rounded-around-5.5`(안쪽 보내기 칸 `rounded-around-2.5` + 여백 12px)이고 Monti 창에 쓴다.
- `width`는 `sm` 288px과 `md` 340px(글 설정 · 파일 상세 · Monti 창)이다.
- 머리 줄은 높이 52px에 `line` 밑줄이 있고, 안쪽 여백은 앞 20 · 뒤 12px다. 제목은 `heading`이고, 그 뒤에 `headerActions`와 닫기 버튼(28px 투명 아이콘 버튼)이 선다. `takesFocus`를 주면 패널이 열릴 때 안으로 초점을 옮기고 닫힐 때 호출 측이 원래 트리거로 되돌릴 수 있다.
- 본문은 `scroll="auto"`면 좌우 20 · 위아래 16px 안쪽 여백을 두고 제 안에서 스크롤한다. `scroll="none"`이면 여백 없이, 대화 칸처럼 스스로 스크롤하는 내용이 본문을 채운다.
- `footer`는 `inset`에서 `line-soft` 윗선과 12px 안쪽 여백을 두고, `floating`에서는 선 없이 좌우 · 아래 12px를 둔다.
- `body="paper"`는 `floating`의 본문만 흰 종이(`block`)로 세우고, 바닥 칸에도 `line` 윗선과 12px 안쪽 여백을 둔다. 읽는 글이나 글감 목록을 머리 · 바닥의 단추와 나눌 때 쓴다(`자료` 패널). 기본 `ground`는 본문을 판과 같은 바탕에 둔다.

#### PopupList · PopupListItem · PopupListSeparator

떠 있는 창(`FloatingPanel surface="floating"`) 이나 옆 패널 안에서 눌러 고르는 줄 목록이다. `"확인할 일"` 팝업과 발행 이력 목록이 쓴다. 스토리: `popup-list.stories.tsx`.

- 줄은 최소 36px, `control` 모서리, 안쪽 여백 좌우 10 · 위아래 8px의 `state-layer` 단추다. 목록이 좌우로 10px 내어 서서 줄의 글자가 창 제목과 같은 세로줄에서 시작한다.
- 줄은 두 칸이다. 왼쪽 칸에는 이름(`label` 600)과 선택적인 흐린 `caption` 설명(`detail`)이 위아래로 서고 둘 다 한 줄로 줄인다. 오른쪽 칸에는 갈래 이름(`tag`, `caption` 600)만 선다. 두 칸 사이는 16px이고, 긴 설명도 오른쪽 칸 아래로 들어가지 않는다.
- 갈래 이름의 결(`tone`)은 `neutral` 흐린 글자(`미확인`), `warning` `status-changed`(`원문 바뀜`), `danger` 빨강(`원문 삭제`)이다.
- `selected`는 옆에 내용을 펼쳐 둔 지금 줄이다. `selected` 바탕으로 서고 `aria-current`로 알린다.
- `PopupListSeparator`는 갈래가 다른 줄 묶음 사이의 1px `line` 가로 선(위아래 6 · 좌우 10px)이다. 창이 틀 바탕이라 `line-soft`는 보이지 않는다.

#### ExcerptList · ExcerptRow

흰 종이(`FloatingPanel body="paper"`) 위에서 훑어 읽는 글감 목록이다. 카드 틀도 줄 사이 선도 없다. 편집기 `자료` 패널의 목록과 찾기가 쓴다. 스토리: `excerpt-row.stories.tsx`.

- 줄은 `control` 모서리에 안쪽 여백 8px, 줄 사이 2px이고, 가리키면 `fill` 바탕이 된다. 이름 링크가 줄 전체를 덮어 어디를 눌러도 열린다.
- 제목(`menu` 600, 한 줄) 아래 흐린 발췌(`menu`, 두 줄까지)와 출처(`caption`, 한 줄)가 선다. `media`는 앞의 56px 그림이다. `untitled`는 제목 대신 본문이 설 때이고, 굵기를 빼고 두 줄까지 보인다.
- `actions`는 가리키거나 키보드로 들어왔을 때만 제목 줄 오른쪽에 겹쳐 뜨는 24px 단추들이다. 줄 높이와 글의 줄바꿈은 바뀌지 않고, 메뉴가 열려 있거나 일하는 동안과 터치 화면에서는 계속 보인다. `trailing`은 늘 서 있는 단추 하나(`연결`)다.
- `done`은 다 쓴 글감이다. 체크와 흐린 취소선 제목, 오른쪽의 흐린 출처만 한 줄로 남는다.

### 입력과 표시

#### SearchInput

앞에 14px 돋보기가 서고, 값이 있으면 24px 지우기 `×`가 서는 검색칸이다. 검색칸 전체가 하나의 채운 면이고, 크기(`sm` · `md`)와 초점 모양은 Input과 같다. `shape`는 `data-shape`로만 남고 모양은 늘 `control` 모서리다. 스토리: `search-input.stories.tsx`.

#### IconPicker

이름표가 달린 아이콘 고르기 칸이다. 고른 아이콘과 이름을 보이는 버튼을 누르면 검색칸 · `기본값` 줄 · 32px 아이콘 격자(8칸)가 있는 판이 열린다. 검색칸은 선 하나로 나뉜 머리에 서고, 그 아래 높이가 늘 같은 격자 칸(256px, 자리가 모자라면 줄어든다)만 스크롤한다. 그래서 찾는 동안 판의 크기와 자리가 바뀌지 않는다. 스크롤하면 떠 있던 말풍선은 닫힌다. Tab은 격자에 한 번만 멈추고 그 안은 화살표로 다닌다. 고르거나 Escape로 닫으면 초점이 여는 버튼으로 돌아온다. 검색은 부르는 쪽이 `query`로 걸러 `groups`로 넘긴다. 스토리: `icon-picker.stories.tsx`.

#### ToggleButton

켜고 끄는 머리 줄 버튼(`글 설정`, 서식 막대)이다. 꺼지면 투명 바탕에 흐린 글자이고 가리키면 `state-layer`가 덮인다. 켜지면 `selected` 바탕에 본 글자로 서고 `aria-pressed`로 알린다. `size`는 `sm` 28 · `md` 32px이고, `iconOnly`면 정사각형이다. 스토리: `controls.stories.tsx`.

#### CodeBlock · CodeBlockHeader · CodeBlockTitle · CodeBlockLanguage · CodeBlockActions · CodeBlockCopyButton · CodeBlockContent · CodeBlockLine

코드, 도구 출력, 로그, 차이(diff)를 담는다. 손으로 만든 `<pre>` 대신 이것을 쓴다. 스토리: `code-block.stories.tsx`.

- `line` 테두리를 두른 `block` 상자이고 모서리는 `rounded-around-2`, 글자는 `control` 단계(`size="sm"`이면 `caption`)다. 내용 칸이 키보드 초점을 받으면 덩어리 전체에 초점 고리가 선다.
- `CodeBlockHeader`는 `fill` 띠이고 아랫선으로 코드와 나뉜다.
- `CodeBlockLanguage`는 머리 줄의 언어 칸(144px)이다. 면 · 테두리 · 초점 고리 없이 글만 보이는 24px 칸이고, `readOnly`면 칸 없이 값을 글자로만 보인다.
- 코드는 줄바꿈하지 않는다. 넘치면 옆으로 스크롤하고, 오른쪽에 더 있는 동안 끝 48px이 흐려진다(`scroll-fade-end`). 넘치지 않거나 끝까지 밀면 흐려지지 않는다. 줄 번호를 켜면 번호와 `+` · `−`가 왼쪽에 붙어 남는다. `wrap`은 도구 출력과 오류에만 쓴다.
- 글 본문 안의 코드 블록(읽기 · 편집기)도 같은 상자와 같은 흐림이다(`reading.css` · `editor.css`).
- `tone="error"`는 실패한 일의 출력이다. 다른 오류와 같은 옅은 빨간 면 + `danger-line` 테두리 + 빨간 글자로 선다.
- 글자 하나만 주면 고정폭으로 보이고, 가리키거나 초점이 들어올 때 오른쪽 위에 복사 버튼이 뜬다(터치 화면은 늘 보인다). 복사하면 2초 동안 체크로 바뀌고 `복사했어요`를 알린다.
- `CodeBlockContent`는 `wrap`, `lineNumbers`, `startLine`, `maxHeight`(`sm` 256 · `md` 384px)를 받는다. `CodeBlockLine`의 `variant`는 `added`(초록 글자, 앞에 `+`), `removed`(`danger-soft` 바탕에 빨간 글자, 앞에 `−`), `highlighted`(`selected` 바탕)다.

#### CodeEditorFrame · CodeEditorArea · CodeNumber · CodeGround · CodeAside

편집기 본문의 고급 코드 블록(실시간 문법 색 · 줄 번호 선택 · 줄 효과 · 접기 · 코드 안 툴팁/글자 접기)에 쓰는 시각 틀이다. `CodeBlock`과 같은 `rounded-around-2` · `line` · `block` 상자이며, 기존 `theme.css` 시맨틱 토큰만 사용한다. 스토리: `code-editor.stories.tsx`.

- `CodeEditorFrame`은 `head`(언어 · 파일 이름 · 읽기 전용 복사 버튼)와 `CodeEditorArea`를 담는다.
- `CodeEditorArea`는 왼쪽 `gutter`(`CodeNumber` 행), 뒤 `grounds`(`CodeGround` 행), 닫힌 접기 우측 `aside`(`CodeAside` 행), 그리고 `white-space: pre` · `overflow-x: auto` 편집 칸을 정확히 24px 행 단위로 맞춘다(`picking` 동안 캐럿 숨김). `[data-token]`의 `--shiki-light`/`dark:--shiki-dark`, `[data-code-hidden]`, `[data-effect]`/`[data-monti-mark]`, `[data-code-wavy]`를 토큰으로 그린다.
- `CodeNumber`는 접기 화살표(`▾`/`▸`), 열린 접기 세로선(`mid`·`end`), `+`/`−`, 줄 번호(`numbersOff` 시 숫자 숨김)를, `CodeGround`는 `neutral`·`focus`·`dim`·`plus`·`minus`·`warning`·`error`·`picked` 바탕을, `CodeAside`는 `"접힌 N줄"` 펼침 버튼을 그린다.

#### MarkdownSource · MarkdownSourcePart

Bear · Obsidian처럼 기호까지 모두 보이는 마크다운 · MDX 원문이다. 도화지(`DocumentCanvas`)의 본문이 원문 하나뿐인 화면(`MDX로 보기`)에 쓴다. 스토리: `markdown-source.stories.tsx`.

- `MarkdownSource`는 상자 없이 흰 판 위에 바로 흐르는 본문 글꼴의 글(16px, 줄 28px)이다. 글 제목과 같은 왼쪽 선에서 시작하고 긴 줄은 접는다. 스크롤과 키보드 초점은 둘러싼 `ScrollArea`가 맡는다.
- `MarkdownSourcePart`는 원문의 한 조각에 모양만 입힌다. 글자를 더하거나 빼지 않고 모두 인라인이라, 끌어 복사한 글이 원문과 같다. 조각 안에 조각을 넣을 수 있다. 원문을 조각으로 나누는 일은 부르는 쪽이 맡는다.
- `kind`: `mark`(기호 · 주소, `ink-soft`), `heading1`~`heading4`(편집기 본문의 제목 단계와 같은 크기 · 굵기, 넷째부터는 본문 크기), `strong`, `emphasis`, `strike`, `link`(본문 링크처럼 밑줄), `quote`(`ink-soft`), `code`(`fill` 면의 고정폭), `codeBlock`(고정폭), `tag`(JSX · HTML 태그와 지시자, 흐린 고정폭).

### 구조 편집

설정 > 컬렉션처럼 스키마의 구조를 보고 고치는 화면이 쓴다. 글자는 상자 선(24px)에서 13px 들어간 한 선에 서고, 한 단계 들어갈 때마다 24px씩 물러난다.

#### RailLayout · RailItem (컬렉션 좌측 레일)

설정 > 컬렉션처럼 대상 목록(왼쪽 `168px` 레일)과 선택된 대상의 상세 영역(오른쪽 `flex-1`)을 나란히 두는 2단 틀이다. 레일에는 `RailItem`(항목 이름 · 선택적 보조 개수 `count` · 활성 상태 `aria-current`)과 하단 `+ 새 컬렉션` 동작이 서고, 오른쪽 상단에는 선택된 컬렉션의 이름·모노 키와 `[기본 | 필드]` 전환이 선다. 폭이 `1024px`보다 좁아지면 레일이 위로 접혀 본문이 전체 폭을 쓴다. 스토리: `rail-layout.stories.tsx`.

#### SplitPreview · SplitPreviewToggle · SplitPreviewBody

고치는 내용(필드 목록) 바로 오른쪽 옆에 그 결과를 보이는 284px 판을 나란히 세우는 복합 틀이다. `SplitPreview`가 문맥을 감싸고, `SplitPreviewToggle`은 구역 머리(`PageSection.actions`)의 보기 전환 왼쪽에 `Divider`와 함께 서서 별도 도구 줄을 만들지 않으며, `SplitPreviewBody`가 내용 오른쪽에 미리보기 판을 세운다. 아래로는 내려가지 않는다. 스토리: `split-preview.stories.tsx`.

- 판은 `block` 면에 `line` 테두리이고 안쪽 여백은 16px, 내용과의 사이는 16px이다.
- 오른쪽 패널(`sidePanelOpen`)이 열려 있고 폭이 560px보다 좁으면 판을 잠시 숨긴다. 적던 값은 남아 패널이 닫히면 그대로 다시 보인다. 패널이 없으면 좁아도 나란히 서고, 판이 절반까지 줄어든다.
- 본문 폭이 420px보다 좁아지면 머리 줄의 `SplitPreviewToggle`이 아이콘 전용 버튼과 말풍선으로 줄어 구역 머리가 두 줄로 접히지 않게 지킨다.
- `onOpenChange`는 폭이 560px 이상인지(`roomy`)를 함께 알린다. 좁은데 패널이 열려 있으면 부르는 쪽이 패널을 닫고 미리보기를 보인다.
- 닫기나 판 안의 Escape로 닫으면 초점이 `미리보기` 버튼으로 돌아온다. 열 때는 초점을 옮기지 않는다.

#### ImpactList · ImpactItem

확인 대화상자(`ConfirmDialog`) 본문 구획 안에서 저장·삭제 시 함께 적용되는 영향 항목을 구조화해 보여 주는 목록이다. 항목 사이는 14px 여백으로 띄우고 바깥 3구획 경계선과 경쟁하는 내부 선은 두지 않는다. 스토리: `impact-list.stories.tsx`.

- 각 `ImpactItem`은 왼쪽에 대상 이름(`wrap-anywhere font-medium text-ink`), 오른쪽에 뱃지 모양의 짧은 작업 태그(`danger` `danger-soft` 바탕 + 빨간 글자 · `neutral` `fill` 바탕 + 흐린 글자), 아래에 1줄 결과 설명(`text-ink-soft text-type-caption`)을 둔다.

#### SwitchBar · SwitchBarItem

탭 아래에서 볼 대상을 가로 한 줄로 고르는 줄이다. 지금 보는 항목은 바탕 없이 굵은 글자로만 서서 위의 `Tabs`와 겹쳐 보이지 않으며, 글자 크기는 부모 `Tab`(`control`, 13px)을 넘지 않는다(`control` 13px). 스토리: `switch-bar.stories.tsx`.

- `label`이 `nav`의 이름이 되고, 지금 보는 항목은 `aria-current`를 단다.
- `end`는 오른쪽 끝에 서는 것(`기본 | 필드`를 고르는 `SegmentedControl`)이다.

#### FieldList · FieldListItem · FieldRow · RowGrip

필드 한 줄씩의 목록이다. 줄 전체가 필드를 여는 버튼이고 이름 뒤에 선택적 모노 `fieldKey` · `badge`(`글 제목` 등)가, 오른쪽에 `필수`와 종류가 선다(폭이 좁아지면 `fieldKey`부터 줄거나 숨는다). 스토리: `field-list.stories.tsx`.

- 손잡이(`RowGrip`)와 `…` 메뉴는 보통 때 숨고, 줄에 마우스를 올리거나 초점이 들어오거나 메뉴가 열려 있을 때 보인다. 마우스를 올릴 수 없는 화면에서는 늘 보인다.
- `RowGrip`은 줄 왼쪽 여백(`place="gutter"`)이나 줄 안(`place="inline"`)에 선다. 끌기와 화살표 키 처리는 부르는 쪽이 넘긴다.
- `FieldListItem`의 `drop`은 끌어 온 것이 놓일 자리를 위나 아래의 선으로 보여 준다.

#### FieldBranchToggle · FieldBranches · FieldBranch

조건부 필드의 분기다. 조건부 `FieldRow`의 **행 맨 앞(왼쪽)**에 최소 `28×28px` 클릭 영역을 가진 트리 펼침 화살표(`›` / `⌄`, `FieldBranchToggle`, `aria-expanded`)가 서고, 이름 뒤에는 분기 수(`분기 3`)가 보조 표시로 선다. 화살표를 누르면 아래에 2px 세로선과 함께 `영상일 때` 같은 제목(`control` 13px, 분기명 굵게 — 하위 `FieldRow` 13px보다 작아지지 않는다)과 하위 필드가 들여 선다. 스토리: `field-list.stories.tsx`.

- `FieldBranch`의 `action`은 제목 옆에 서는 것(`+ 하위 필드 추가`나 `비어 있음`)이다.

#### OptionList · OptionRow · OptionAdd

패널 안에서 선택지나 분기의 이름을 옮기고 빼고 더하는 목록이다. 스토리: `option-list.stories.tsx`.

- `OptionRow`, `OptionAdd`, 인라인 추가 입력(`Input size="sm"` · `Button size="sm"`)이 모두 **28px(`h-7`)** 높이 리듬을 공유하고, 목록(`<ul>`)과 `footer` 사이에 추가 간격 없이 이어져 첫 항목이 생길 때나 저장·되돌리기 후 입력 칸이 닫힐 때 레이아웃 시프트가 나지 않는다.
- 하나 남은 이름처럼 뺄 수 없으면 `fixed`로 `×`를 끈다.
- `footer`에는 `OptionAdd`나, 누른 뒤의 `size="sm"` 입력칸이 선다.

#### DetailList · DetailItem · SectionStack · StackSection

읽기 전용 값의 `이름 — 값` 목록과, 가는 선으로 나눈 구역이다. 스토리: `detail-list.stories.tsx`.

- 키처럼 그대로 옮겨 적는 값은 `mono`로 쓴다. `DetailList`의 `fit="page"`는 화면 본문의 읽기 전용 항목을 가는 선으로 나눈 44px 줄로 정돈한다(`fit="panel"`은 패널 안의 조밀한 목록).
- `SectionStack`은 `FloatingPanel` 본문(`fit="panel"`)이나 화면 본문(`fit="page"`)의 폭에 맞추고, `StackSection` 구역 제목은 `design.md` 규칙대로 두 자리 모두 `heading`(14px Bold)을 써서 하위 `control`/`menu`(13px) 항목보다 위계를 유지한다.
- 두 구역 `Dialog`의 곁 구역(248px)처럼 좁은 자리에서는 `StackSection size="sm"`을 쓴다. 제목은 흐린 `label`(12px)이고 안의 것은 8px 사이로 쌓인다. 제목 줄 오른쪽 끝의 `action`(`size="xs"` 버튼 · 상태 글)은 나타나고 사라져도 줄 높이(24px)를 바꾸지 않는다.

### 떠 있는 것과 알림

#### Dialog · ConfirmDialog

가운데 뜨는 대화상자다. 스토리: `dialog.stories.tsx`, `confirm-dialog.stories.tsx`.

- 떠 있는 판이고 `rounded-block` 모서리, 안쪽 여백 20px, 폭 최대 384px, 사이 16px, `shadow-float`이며 뒤에 `overlay` 막이 깔린다. 제목은 한 줄 `heading`, 설명은 흐린 `menu`다. 본문은 넘치면 제 안에서 스크롤하고, `actions`는 오른쪽 아래에 8px 사이로 선다.
- `Dialog`의 제목 줄(최소 32px) 오른쪽 끝에는 닫기 버튼(28px 투명 아이콘 버튼, 이름 `닫기`)이 늘 서고, 그 왼쪽에 `headerActions`(검색칸 · `올리기`)가 8px 사이로 선다.
- `Dialog`의 `size`는 `md`(기본, 폭 384px)와 `lg`다. `lg`는 미디어 고르기처럼 격자를 담는 자리이고 폭 864 · 높이 592px로 고정되어, 찾은 개수가 달라져도 창 크기가 그대로다. 버튼 줄 위에 판 끝까지 닿는 `line` 윗선이 서고 본문은 그 선까지 스크롤된다. 창이 작으면 둘레에 16px를 남기고 줄어든다.
- `Dialog`의 `footerStart`는 버튼 줄 왼쪽 빈자리에 서는 짧은 상태 글(연결 확인 성공 등)이다. 본문 왼쪽 선에서 시작하고, 나타나고 사라져도 창 높이가 그대로다. 오류처럼 긴 글은 본문에 `Banner`로 둔다.
- `Dialog`에 `side`를 주면 읽으며 정리하는 두 구역 창이 된다. 폭 760px에 높이는 600px로 고정해, 담긴 것을 바꿔도 바닥 줄의 단추가 움직이지 않는다. 왼쪽 본문 구역은 `block`, 오른쪽 곁 구역(248px)은 `frame` 바탕에 `line` 경계다. 두 구역은 따로 스크롤하고, 곁 구역의 머리 줄(52px: `start` · `tools` · 닫기)과 바닥 줄(`footer`)은 `line` 선으로 나뉘어 제자리에 남는다. 곁 구역의 내용은 `SectionStack`과 `StackSection size="sm"`으로 나눈다. `title`은 화면 읽기 프로그램에만 남고, 열릴 때 초점은 창 자체가 받는다. `notice`는 본문 구역 맨 위에 고정되는 알림이다. 창을 연 채 담긴 것을 바꿀 때는 `contentKey`를 바꾼다: 두 구역은 새로 시작하고 머리 · 바닥 줄과 초점은 남는다. 640px보다 좁은 창에서는 높이가 내용을 따라 400~672px이고 곁 구역이 본문 아래로 내려간다.
- `Dialog`는 닫기 버튼 · Escape · 바깥 클릭으로 닫힌다. 닫히면 초점이 연 버튼으로 돌아가고, 창이 열린 사이 그 버튼이 사라질 수 있으면 `finalFocus`로 초점을 둘 곳을 정한다. `ConfirmDialog`는 바깥을 눌러도 닫히지 않고 `취소`(투명 버튼)와 확인으로만 끝난다. 확인 버튼은 `primary`이고, `danger`면 빨간 글자 버튼이다. `children`으로 목록이나 상세 내용을 덧붙이면 머리 · 본문 · 버튼 줄을 판 끝까지 닿는 1px 선(`border-line dark:border-line-soft`)으로 3구획 분리하고 본문만 스크롤된다. `pending`이면 확인 버튼이 도는 표시로 바뀌고 두 버튼과 Escape가 모두 막힌다.

#### Banner

한 줄짜리 알림 띠다. 스토리: `banner.stories.tsx`.

- 최소 높이 48px, 모서리 `rounded-around-2`, 안쪽 여백은 아이콘 쪽 14 · 글자 쪽 16px(버튼이 있으면 뒤 10px), 사이 8px이고, 글자는 `control` 단계 600, 앞에 16px 아이콘이 선다.
- `tone="info"`는 `fill` 바탕에 흐린 `Info` 아이콘이고 `role="status"`로 알린다. `tone="error"`는 `danger-soft` 바탕 + `danger-line` 테두리에 빨간 글자와 `CircleAlert` 아이콘이고 `role="alert"`로 알린다.

#### LoadMore

목록 끝에서 다음 묶음을 이어 부른다. 스토리: `load-more.stories.tsx`.

- 가운데에 28px `secondary` 버튼(`더 보기`)이 위아래 16px 여백으로 선다. 버튼이 화면에 들어오면 저절로 부르고, 눌러도 부른다. 부르는 동안(`loading`)은 버튼이 꺼진 채 도는 표시를 보인다.
- `error`를 주면 버튼 위 12px에 오류 띠(`Banner`)가 서고, 버튼을 눌러야 다시 부른다. `paused`면 저절로 부르지 않고 누를 수만 있다.
- 남은 것이 없으면 쓰는 쪽이 세우지 않는다.

#### BulkActionBar

목록에서 고른 항목에 한꺼번에 할 일을 모은 막대다. 스토리: `bulk-action-bar.stories.tsx`.

- 뒤집힌 판(`data-monti-inverse`)이고 높이 44px, 모서리 `rounded-around-2`, 안쪽 여백 앞 16 · 뒤 8px, 개수와 `선택 해제` 버튼 사이 8px, 사이 4px, `control` 단계 600, `shadow-float`이다. 안의 버튼 색은 뒤집힌 판이 맞춘다.
- 앞에 `N개 선택`과 선택 해제 `×`(24px)가 서고, 뒤에 할 일 버튼이 선다. 지우는 일은 맨 끝에 둔다. `count`가 0이면 숨는다. `role="toolbar"`다.

#### ModeBar

잠깐 들어간 상태(번역 블록을 잇는 중 등)를 알리고 끝내게 하는 막대다. 자리는 `SourceSplit`의 `floatingBar`(판 아래 가운데에서 16px 위)다. 스토리: `mode-bar.stories.tsx`.

- `BulkActionBar`와 같은 뒤집힌 판(`data-monti-inverse`)이고 높이 44px, 모서리 `rounded-around-2`, 안쪽 여백 앞 14 · 뒤 8px, 사이 8px, `control` 단계 600, `shadow-float`이다.
- 앞에 흐린 16px 아이콘(`icon`, 예: `Link2`)과 한 줄 글(`연결할 번역 블록을 클릭하세요`), 1px × 16px `line` 세로 선, 바탕 없는 `취소`(`quiet` `sm`)가 선다. `shortcut`을 주면 `취소` 뒤에 키캡(`Kbd`, `Esc`)이 서고, 글쇠는 부르는 쪽이 받는다.
- 좁으면 글만 말줄임된다. 글은 `role="status"`로 읽힌다.

#### Toast

잠깐 떴다 사라지는 완료 알림(`저장했어요`)이다. 떠 있는 판이고 최소 높이 40px, 모서리 `rounded-around-1.5`, 좌우 안쪽 여백 16px(아이콘 쪽 14, 버튼이 있으면 뒤 6px), 아이콘과 글자 사이 8px, `menu` 단계 500, `shadow-float`이며 `aria-live="polite"`로 알린다. 자리는 PageShell의 `toast`가 잡는다. 스토리: `toast.stories.tsx`.

#### Tooltip · TooltipProvider

아이콘만 있는 버튼 같은 것에 이름을 보이는 짧은 툴팁이다. 가리키거나 키보드 초점이 닿으면 열린다. 뒤집힌 판이고 높이 28px, 좌우 안쪽 여백 10px, `control` 모서리, `label` 단계 600이다. `side`는 `top`(기본)과 `right`(화면 가장자리에 붙은 요소)다. `TooltipProvider`는 여는 지연을 함께 나누도록 화면 뿌리에 하나 둔다. `disabled`는 툴팁만 끄고, `keepOnClick`은 눌러도 열어 두어 바뀐 이름(`복사했어요`)을 이어 보인다. 가리키던 요소가 스크롤로 밀려나는 자리는 `open` · `onOpenChange`로 직접 닫는다. 스토리: `tooltip.stories.tsx`.

#### EmptyState

목록이 비었을 때 무엇이 모이는지와 처음 할 일을 알린다. 스토리: `empty-state.stories.tsx`.

- 가운데 세로 묶음(최대 폭 384px, 사이 14px)에 `illustration`, 제목(`heading-lg`), 설명(흐린 `menu`), `action`(사이 8px)이 선다.
- Monti 그림은 상태에 맞는 자세(`MontiMotion` `xl`)로 둔다. 빈 목록 `empty`, 검색 결과 없음 `search`, 없는 글 `dizzy`, 불러오기 오류 `problem`, 준비 중 `puddle`이다. 빈 미디어처럼 그저 비어 있는 곳은 그림 없이 글과 버튼만 둔다. 그림 아래에 바닥 그림자는 두지 않는다.

#### 읽기 상태 안내

처음 읽기 실패와 한 번 성공한 결과를 다시 읽지 못한 상태를 구분한다. 성공한 결과가 0건이어도 이전 빈 상태와 그 작업 단추를 유지하고, 다시 읽기 실패 안내를 함께 표시한다. 다시 시도는 실패한 읽기만 요청한다. 다음 묶음 오류는 기존 이어 불러오기에서 처리한다. 보호 세션, 편집기를 새로 열 때 삭제된 글 확인, NOT_FOUND, 동시 수정, 쓰기 승인·복원 검증의 기존 안전 조건을 변경하지 않는다.

읽기 실패는 공용 Retry 안내가 소유한다. 표준 알림 띠는 secondary sm, 좁은 띠는 기존 xs 단추, 가운데 안내는 EmptyState와 problem 그림 및 primary 다시 시도 단추를 쓴다. 화면마다 제목·설명·바깥 여백을 지정할 수 있으나 같은 알림의 내부 줄과 단추는 반복하지 않는다. 가운데 지연 텍스트 로딩도 한 부품을 쓰고 목록·폼·카드의 구조가 다른 로딩은 기존 Skeleton으로 표현한다. EmptyState의 처음 작업, 검색 없음과 목록 없음, 각 화면의 구조는 유지한다.

### 편집기

본문 위와 여백에 서는 부품이다. 누르는 버튼은 모두 본문의 초점과 고른 글자를 그대로 두고, 이름은 툴팁으로 보인다.

#### DocumentCanvas

글 한 편을 그리는 공용 도화지다. 편집기, 원문 칸, 읽기 화면이 모두 이 틀 하나로 같은 여백과 같은 본문 폭을 쓰므로, 원문 칸과 번역 칸을 나란히 두어도 글이 칸 안의 같은 자리에 선다. 스토리: `document-canvas.stories.tsx`.

- 자리는 위에서부터 `banner`(원문 조회 실패 `다시 시도` 같은 알림), `meta`(제목 바로 위 `caption` 한 줄: 편집기는 발행 상태 · 발행 시각, 원문 칸은 원문 언어), `title`(편집기는 `Textarea variant="title"`, 읽기와 원문은 `<h1>`), `children`(본문 렌더러 `BodyEditor`와 그 여백 오버레이)이고, 서로 20px씩 떨어진다. 세 자리 모두 최대 672px(`max-w-2xl`) 폭에 선다.
- 여백은 위 64px(판 모서리에 뜬 막대의 아래 끝 48px에서 16px 아래), 아래 48px, 왼쪽 96px, 오른쪽 24px이다. 왼쪽 96px은 여백에 서는 것들의 자리다. 원문 상태와 단추(`SourceMargin` 76px과 글 사이 10px, 바깥 10px)나 편집기의 `[+][⋮⋮]` 손잡이가 본문 폭과 자리를 밀지 않고 그 안에 선다. 오른쪽 24px은 칸 끝에서 5px 떨어진 4px 스크롤 막대를 비킨다.
- 틀은 컨테이너(`@container`)라 칸의 폭으로 판단한다. 칸이 본문 폭과 양쪽 96px을 다 담는 864px(54rem) 이상이면 좌우 여백이 96px로 같아지고 글이 가운데에 선다.
- `centered`는 본문 대신 서는 안내(`EmptyState`)를 제목 구분선 아래 남은 판의 가로 · 세로 한가운데에 놓는다. 판 높이를 채우는 `ScrollArea` 안에서 쓴다.
- `titleGutter`를 주면 제목 왼쪽 10px, 제목 첫 줄(`text-type-prose-h1`의 한 줄 40px)의 가운데에 선다. 있든 없든 제목과 본문의 자리와 폭은 같다.

#### Anchored

편집기의 떠 있는 것이 서는 자리다. 스스로 판을 그리지 않고 초점도 옮기지 않으며, 닫는 때는 쓰는 쪽이 정한다. 따로 스토리가 없고 아래 부품들의 스토리에서 함께 본다.

- `anchor`는 요소이거나, 지금 자리를 재어 돌려주는 `spot`(고른 글자 · 첫 줄 · 표의 한 열)이다. `null`이면 아무것도 띄우지 않는다.
- 담긴 단추는 떠 있는 동안 늘 Tab 순서에 있다. 초점이 본문으로 돌아온 뒤에도 Tab으로 다시 들어간다.
- `place`는 여섯 가지다. `block-left`는 블록 왼쪽 4px, 첫 줄 높이의 가운데(블록 손잡이), `selection-above`는 고른 글자 위 8px(서식 막대), `below-start`는 글자 아래 6px(슬래시 메뉴 · 링크 카드), `table-above` · `table-left`는 표 바깥 4px(표 손잡이), `over-box`는 상자 위에 같은 크기로 겹친 자리(놓을 자리 선 · 표의 `+` 띠 · 열 너비)다.
- `selection-above`와 `below-start`는 자리가 모자라면 반대쪽으로 넘어가고, `within`을 주면 그 글 칸의 양옆을 벗어나지 않는다. 이 둘은 WorkspaceShell의 층에 서고, 오른쪽 아래에 뜬 창(Monti 창 · 상태 줄 팝업)은 그 위에 뜬다. 열어서 고르거나 적고 나면 닫히는 판(슬래시 메뉴 · 플러그인 선택 창 · 속성 입력 창)은 `overPanels`를 주어 메뉴처럼 그 창 위에 세운다.
- 나머지는 시킨 자리에 그대로 선다. ScrollArea 안에서 쓰며, 글과 함께 스크롤되고 끝에서 글자처럼 잘린다.

#### FloatingBar · FloatingBarButton · FloatingBarSeparator

글 위에 뜨는 한 줄 도구 막대(서식 막대 · 블록 막대)다. 스토리: `floating-bar.stories.tsx`.

- 떠 있는 판이고 모서리 `rounded-around-1`, 안쪽 여백 4px, 버튼 사이 2px, `shadow-float`이며 `role="toolbar"`다. 줄을 바꾸지 않는다.
- `FloatingBarButton`은 28px 투명 아이콘 버튼(흐린 16px 아이콘)이다. 켜진 서식(`pressed`)만 `fill-hover` 바탕에 본 글자로 서고, `tone="danger"`는 빨간 아이콘이다. `trigger`로 감싸면 메뉴나 팝오버를 연다.
- `FloatingBarSeparator`는 묶음 사이의 1×16px `line` 세로 선(양옆 4px)이다.

#### CommandList · CommandListGroup · CommandListItem · CommandListEmpty

초점은 본문에 둔 채 글쇠로 고르는 목록(슬래시 메뉴)이다. 고른 줄과 글쇠는 쓰는 쪽이 맡는다. 스토리: `command-list.stories.tsx`.

- 떠 있는 판(폭 288px, 모서리 `rounded-around-1.5`, 안쪽 여백 6px, `shadow-float`)이고, 높이가 328px를 넘으면 제 안에서 스크롤한다. 선택적 `search` 슬롯으로 상단 고정 검색 입력(언어 선택기 등)을 둘 수 있다.
- 묶음 머리는 26px 흐린 `caption`, 묶음 사이는 8px다. 줄은 34px, `control` 모서리에 16px 흐린 아이콘 · 이름(`menu`)이 서고, 끝에 같은 일을 하는 마크다운 글자(`hint`, 흐린 고정폭 `caption`)가 선다. 한 줄 설명은 쓰지 않는다.
- 고른 줄(`active`)에만 `state-layer`가 덮이고, 글쇠로 옮기면 목록이 따라 스크롤한다. 포인터는 움직일 때만 고른 줄을 바꾼다.
- 맞는 것이 없으면 `CommandListEmpty`(`맞는 블록이 없어요`)만 선다.

#### BlockHandle · DropLine · HeldBlock

블록 왼쪽 여백의 `+`와 손잡이, 끌어 옮길 때의 모습이다. 스토리: `block-handle.stories.tsx`.

- `BlockHandle`은 24px 투명 아이콘 버튼 둘(`rounded-mark`)이 붙어 선 한 쌍이다. `+`는 이 블록 아래에 새 블록을 넣고, 손잡이는 끌면 블록을 옮기고 눌렀다 떼면 메뉴를 연다. 다루는 중(`active`)이면 손잡이가 `selected` 바탕에 본 글자색이 된다.
- `DropLine`은 놓을 자리를 알리는 2px `primary` 선이고 왼쪽 끝에 8px 동그라미가 선다.
- `HeldBlock`은 포인터를 따라다니는 조각이다. 떠 있는 판이고 높이 32px, 폭 최대 288px, `control` 모서리, `shadow-float`에 흐린 블록 종류(`label`)와 글(`control`, 말줄임)이 선다.

#### BlockBox · BlockBarPlace · ResizeCorner

이미지 · 파일처럼 통째로 고르는 블록의 틀이다. 스토리: `editor-blocks.stories.tsx`.

- `BlockBox`는 면이나 여백 없이 선만 두른다. 누를 수 있는 블록(`pointable`)을 가리키면 1px `line-strong`, 고르면(`selected`) 2px `primary` 선이다. `corner`는 `block`(이미지 · 코드)과 `control`(한 줄 카드)이고, `width`는 px나 글 칸에 대한 %다. 크기를 바꾸는 동안 `measure`를 주면 아래 가운데에 지금 크기가 뒤집힌 판(24px)으로 뜬다.
- `BlockBarPlace`는 막대 자리다. `inset-top-right`(기본)는 블록 안 오른쪽 위 8px에 겹치고, `inset-bottom-right`는 오른쪽 아래 8px에, `above`는 블록 위 8px에 선다. 막대보다 낮은 블록에서는 `inset-*`이 세로 가운데에 서서 앞뒤 블록을 덮지 않는다. 글을 담는 맞춤 블록은 이 차례로 글을 가리지 않는 첫 자리를 고르고, 다 막혔으면 앞 문단 대신 제 블록에 겹친다. 막대가 제 글을 가리는 블록(파일 · 코드)이나 막대보다 좁은 이미지에 `above`를 쓰고, `align`을 이미지 정렬과 맞춘다.
- `ResizeCorner`는 고른 이미지의 모서리 손잡이다. 12px 동그라미(`primary` 2px 테두리)에 누르는 영역은 24px다. 끌면 너비가 바뀌고 높이는 비율대로 따라온다. 움직일 수 있는 쪽에만 둔다: 왼쪽 정렬은 오른쪽 둘, 오른쪽 정렬은 왼쪽 둘, 가운데 정렬(`centered`)은 넷 다. 아래쪽 손잡이는 ←→(16px씩) · Home · End로도 바꾸고, 끄는 중 Escape는 처음 너비로 되돌린다.

#### UploadingImage

올리는 중인 본문 이미지다. 40%로 흐린 미리보기 아래쪽에 올린 만큼(`올리는 중 62%`, 뒤집힌 판 24px)과 4px 막대가 선다. 미리보기가 원본 비율로 자리를 잡아, 다 올라가도 아래 글이 움직이지 않는다. 미리보기가 없으면 `fill` 면(높이 240px)에 이미지 아이콘이 선다. 스토리: `editor-blocks.stories.tsx`.

#### FileBlockCard

본문 속 파일 한 줄이다. 고르기와 막대는 `BlockBox corner="control"`이 맡는다. 스토리: `editor-blocks.stories.tsx`.

- 높이 48px, `control` 모서리, `line` 테두리, 흰 판 바탕이다. 앞에 흐린 아이콘, 이름(`body`, 말줄임), 끝에 종류와 크기(`PDF · 2.3 MB`, 흐린 `caption`)가 선다. 이름이 길어도 종류와 크기는 줄이지 않는다.
- `tone="danger"`는 파일을 찾을 수 없거나 올리지 못한 때다. 다른 오류와 같은 `danger-soft` 면 + `danger-line` 테두리에 아이콘과 까닭이 빨갛다. `action`에는 `다시 시도`(`sm`) 버튼 하나를 둔다.
- `href`를 주면 카드 전체가 받기 링크다. 본문 안에서도 밑줄이 붙지 않고, 키보드 초점은 `focusRing`이 카드 둘레에 선다.

#### BlockFallbackCard

제 모양이 없는 맞춤 블록을 본문에서 대신하는 카드다. 사이트가 그 종류의 컴포넌트를 주지 않았거나 컴포넌트가 그리지 못했을 때 선다. 고르기와 막대는 `BlockBox`가 맡는다. 스토리: `block-fallback-card.stories.tsx`.

- `control` 모서리, `line` 테두리, 흰 판 바탕이고 안쪽 여백은 위아래 10 · 좌우 12px다. 머리 줄에 흐린 16px 아이콘, 종류 이름(`label` 600), 한 줄로 줄인 속성(흐린 `caption`, 말줄임)이 서고, 8px 아래에 안의 글이 그대로 선다. 안의 글이 없으면 머리 줄만 선다.
- `notice`를 주면 다른 오류와 같은 `danger-soft` 면 + `danger-line` 테두리에 아이콘과 까닭이 빨갛다. 까닭은 줄이지 않고, 오류의 자세한 내용(스택)은 보이지 않는다.

#### LinkCard

커서가 링크 위에 있을 때 뜨는 카드다. `FloatingBar`에 주소(`label`, 최대 256px에서 말줄임)와 열기 · 복사 · 수정 · 링크 빼기 버튼이 선다. 복사하면 2초 동안 체크로 바뀌고 `복사했어요`를 알린다. `readOnly`면 열기 · 복사만 남는다. 주소가 안전한지는 쓰는 쪽이 먼저 검사한다. 스토리: `floating-bar.stories.tsx`.

#### MarkCard

커서가 속성 있는 맞춤 마크 안에 있을 때 뜨는 카드다. `LinkCard`와 같은 막대에 마크의 아이콘 · 이름(`label`) · 지금 값(`ink-soft`)과 수정 · 제거 버튼이 선다. `onEdit`을 주지 않으면 수정 버튼을 두지 않는다. 이름과 값은 저마다 최대 256px에서 말줄임하고, 값이 없으면 이름만 보인다. 스토리: `floating-bar.stories.tsx`.

#### TableGrip · TableAddStrip · TableColumnResize

표 가장자리의 도구다. 보이는 조각은 얇고 누르는 영역은 24px 이상이다. 스토리: `table-grips.stories.tsx`.

- `TableGrip`은 커서가 있는 열의 위쪽(24×12px), 행의 왼쪽(12×24px)에 서는 둥근 `fill` 조각이다. 누르면 열 · 행 메뉴가 열리고, 열려 있거나 다루는 중(`active`)이면 `primary`로 찬다.
- `TableAddStrip`은 표 끝에서 4px 떨어진 두께 16px의 `+` 띠다. 오른쪽 띠는 열을, 아래 띠는 행을 더한다.
- `TableColumnResize`는 열 경계를 끄는 손잡이다. 평소에는 보이지 않고, 가리키거나 끌거나 초점이 닿으면 경계에 2px `primary` 선이 선다. 글쇠는 `ResizeCorner`와 같다.

#### FootnoteList · FootnoteItem

본문 맨 아래에 각주가 모이는 자리다. `line` 윗선과 16px 여백으로 본문과 나누고, 각주가 없으면 두지 않는다. 각주는 8px 사이로 쌓이고, 하나에 흐린 번호, 글(`body`), 지우기 버튼(24px 투명 버튼, 빨간 아이콘)이 나란히 선다. 글이 여러 줄이면 번호와 버튼은 첫 줄에 남는다. `readOnly`면 지우기 버튼이 없다. `blockId`를 주면 각주 줄에 `data-block-id`로 달려, 번역 칸이 각주를 원문 블록과 잇는다. 스토리: `footnote-list.stories.tsx`.

### 번역

원문 언어와 번역을 견주고, 번역한 블록과 칸을 확인하는 부품이다. 원문이 바뀐 곳은 어디서나 `status-changed` 600 글자(`바뀜`)로 알리고, 무엇이 바뀌었는지는 `SourceDiff`로 보인다. 세로 막대는 쓰지 않고, 점은 발행 상태의 표시라 `바뀜` 옆에 붙이지 않는다. 모아 보기는 `Overview/Translation`이다.

#### LocaleMenu

이 글의 언어를 바꾸고, 없는 언어를 더하고, 지금 언어를 관리하는 메뉴 단추다. 스토리: `locale-menu.stories.tsx`.

- 단추는 언어 이름이다. `variant`는 `quiet`(기본, 바탕 없이 본 글자 600, 목록 · 편집 화면 하단 상태 줄, `∨` 없음)와 `secondary`(이름 뒤에 흐린 16px `∨`)이고, `size`는 `sm`(기본) · `md`다. 접근성 이름은 `언어: English`다.
- 메뉴는 이 글에 있는 언어를 먼저 하나만 고르는 줄로 적는다. 줄마다 앞의 발행 상태 점(12px 자리, `StatusDot`의 점 모양만, 상태 이름은 화면 읽기용으로만), 이름, 이름 바로 뒤의 `원문`(바탕 없는 흐린 `caption`)이나 원문 바뀜 개수(`status-changed` `caption` 600, `tabular-nums`, 99를 넘으면 `99+`)가 서고, 오른쪽 끝에는 지금 언어의 체크(`aria-checked`)만 단독으로 선다.
- 그 아래 구분선과 `언어 추가 ›`(없는 언어가 있고 `onAdd`가 있을 때), 다시 구분선과 `원문 언어로 바꾸기` · 빨간 `이 언어 지우기`(지금 언어가 원문이 아니고 이 글에 있으며 콜백이 있을 때)가 선다. 확인 창은 부르는 쪽이 띄운다.
- 미번역으로 열었으면 체크가 없고 관리 항목도 없다. 단일 언어 사이트에서는 부르는 쪽이 그리지 않는다.

#### SourceSplit

편집 판 안을 원문 칸과 번역 칸으로 나누는 틀이다. 스토리: `source-split.stories.tsx`.

- 전폭 머리 줄 없이 원문 칸과 번역 칸이 모두 판의 맨 위(`top: 0`)에서 바로 시작하고 세로 경계선도 판 전체 높이를 잇는다. `sourceHeader`를 주면 원문 칸 우상단 모서리(분할선 왼쪽 10px)에 `EditorTopbar`와 같은 규칙의 모서리 캡슐(스크롤 맨 위에서는 평평하고, 스크롤되면 `popover` 바탕 + `shadow-float`)로 떠서 행 맞춤 토글 · 닫기 단추만 담는다. 원문 언어(`원문 · 한국어`)는 원문 칸 `DocumentCanvas`의 `meta`로 제목 바로 위에 두어, 번역 칸의 발행 상태 줄과 같은 높이에 서고 두 제목도 나란해진다. 닫힌 원문 칸을 여는 단추는 편집 화면 `EditorTopbar`에, 언어 메뉴와 `"확인할 일 N"` 팝업 단추는 하단 상태 줄(`StatusBar`)에 둔다.
- 원문 칸(`aside`, 이름 `원문`)은 따로 바탕이나 면(`data-monti-surface`)을 두지 않고 번역 칸과 같은 `block` 판 위에 선다. 두 칸은 경계선 하나로만 나뉜다.
- `source`가 없으면(원문 언어로 볼 때) `open`이어도 원문 칸과 경계가 서지 않는다.
- `floatingBar`(잇는 중 안내 같은 `ModeBar`)를 주면 두 칸을 밀지 않고 판 아래 가운데에서 16px 위에 뜬다(`PageShell`의 `floatingBar`와 같은 자리, 8px 아래에서 떠오르며 나타남). 막대는 경계 손잡이 위에 뜨고, 둘레의 빈 곳은 손잡이를 그대로 누를 수 있다.
- 두 칸은 처음 50:50이고 `aligned`가 거짓이면 두 칸이 따로 스크롤되고, 참이면 하나의 `ScrollArea`로 묶여 함께 스크롤된다(가로 표 선 없이 연결된 블록끼리 높이를 맞출 수 있다). 두 칸의 `ScrollArea`는 `corner="none"`이라 평평한 위 끝이 깎이지 않는다.
- 두 칸은 똑같이 여백을 두지 않는다. 부르는 쪽이 양쪽 모두 안에 `DocumentCanvas`를 세워 여백과 글 폭을 그 틀에 맡기므로, 반으로 나누면 원문 제목과 번역 제목이 칸 안의 같은 자리, 같은 폭에 선다. 원문 칸의 블록 상태와 단추는 글 왼쪽 여백에 `SourceMargin`으로 선다.
- 경계는 누르는 폭 8px(선 양옆 4px)의 손잡이이고, 쉴 때 1px `line`, 가리키거나 끌거나 초점이 닿으면 2px `primary` 선이다. 원문 칸의 스크롤 막대는 다른 칸처럼 경계선에서 5px 떨어져 서서 손잡이와 겹치지 않는다. ←→ 16px씩, Home · End는 끝까지, 두 번 누르면 반으로 돌아오고, 끄는 중 Escape는 처음 폭으로 돌린다. 몫은 25~75%이고, 판이 넉넉하면 두 칸 모두 240px보다 좁아지지 않는다. `ratio` · `onRatioChange`로 바깥이 기억할 수 있다.
- 원문 칸을 여닫거나 행 맞춤을 전환해도 번역 칸(children)은 같은 자리에 남아 편집기가 새로 만들어지지 않는다.

#### SourceMargin · sourceStateLabel

원문 칸의 블록 하나(본문 제목도 하나) 왼쪽 76px 여백 자리다. 상태, 연결, 제외, 원문이 바뀐 곳을 보인다. 원문 글은 이 부품 밖에 선다: 원문 칸을 본문 렌더러로 그릴 때는 블록마다 글 왼쪽 여백에, 제목은 `DocumentCanvas`의 `titleGutter`에 세운다. 스토리: `source-margin.stories.tsx`.

- 폭은 76px(24px 단추 셋과 그 사이 2px씩이 넘치지 않는 폭)이고 높이는 부르는 쪽 자리를 다 채운다. 표시와 단추는 오른쪽 끝에 붙어 그 자리의 세로 가운데에 서므로, 부르는 쪽은 글 첫 줄 높이(본문 글 한 줄, 제목 40px)의 자리를 글 왼쪽 10px에 준다. 위치와 크기는 감싸는 자리가 정하고, 부품은 `className`을 받지 않는다.
- 글의 흐림 · 강조 면은 부르는 쪽이 글에 직접 깐다. 글 블록(문단 · 제목 · 각주)은 커서가 있는 블록(`active`)의 `fill` 면과 잇는 중의 `selected` 면 + 1px `primary` 테두리가 글 뒤에 글 상자보다 넓게(가로 10px · 세로 6px) 깔려, 면이 있든 없든 글이 움직이지 않고 번역 칸의 글과 같은 자리에 선다. 제 상자가 있는 블록(`CodeBlock` · `FileBlockCard` · 표 · 그림 · 원문 그대로 블록)은 바깥에 면을 덧대지 않고 제 상자를 바로 바꾼다(`active`는 `line-strong` 테두리와 `fill` 바탕, 잇는 중은 2px `primary` 둘레와 `selected` 바탕, 그림은 둘레 안쪽 2px 선). `seen`은 흐린 글자(`active`면 본 글자), `seen` + `excluded`는 글만 60%로 흐려 흐려도 읽힌다.
- `unseen`: 쉴 때 자리는 비어 있고, 가리키거나 초점이 들어오면(터치 화면은 늘) 24px `연결`(`onLink`가 없으면 꺼짐)과 `번역 안 함`이 선다. 연결도 제외도 없는 블록(본문 제목)에는 `확인` 하나가 선다.
- 잇는 중(`linking`): `연결`을 누르면 부르는 쪽이 이 블록을 잇는 중으로 두고 번역 블록을 고르게 한다. `연결` 자리 단추는 `primary`로 찬 채 늘 보이며 이름이 `연결 취소`, `aria-pressed`가 켜진다(누르면 다시 `onLink`). `번역 안 함`은 숨는다. `연결`과 `연결 취소`는 같은 자리의 같은 단추라, 키보드로 눌러 오가도 초점이 그 단추에 남는다.
- `seen`: 쉴 때 흐린(`line-strong`) 14px 체크가 서고, 가리키면 같은 자리에서 `연결 끊기`로 바뀐다.
- `seen` + `excluded`: 쉴 때 `line-strong` 금지 표시, 가리키면 `제외 해제`다.
- `outdated`: `status-changed` `caption` 600 글자 단추 `바뀜`이 서고, 누르면 원문 글 아래 왼쪽 끝에 카드가 열린다. 열린 동안 단추에 `fill` 면이 깔린다. 카드는 Escape, 바깥 누르기, `×`, `확인`으로 닫힌다. `open` · `defaultOpen` · `onOpenChange`로 바깥이 정할 수도 있다. `outdated`의 단추는 `바뀜` 하나다(`삭제됨` 카드는 없다).
  - 카드는 `FieldSource`의 카드와 같은 판(테두리 없음, 사방 16px 여백, `around-3` 모서리, 안쪽 채운 면 없음)과 세 구역(나눔 선 없이 12px 여백)이다: 머리에 `원문이 바뀌었어요`(이름이 없어 홀로 제목이라 `status-changed` `control` 600)와 `×`, 몸에 `diff`(보통 `SourceDiff`, 높이 448px까지 `ScrollArea`), 바닥 오른쪽 끝에 `extra`와 `확인`(`primary`). `확인`은 콜백을 부르고 카드를 닫는다.
  - `anchor`로 원문 글을 주면 카드가 그 글 아래 왼쪽 끝에 붙는다. 없으면 이 자리에 붙는다.
- `원문 그대로 넣기`(`onCopy`, 이름은 `labels.copy`): 원문을 이어진 번역 블록에 그대로 넣는다(없던 번역은 채우고, 있던 번역은 덮어쓴다). 주면 모든 상태(`unseen`, `seen`, `seen` + `excluded`, `outdated`)의 자리 맨 앞(왼쪽)에 24px `ArrowRightToLine` 단추가 다른 단추처럼 가리키거나 초점이 들어올 때(터치 화면은 늘) 선다. 맨 앞에 서므로 쉴 때의 표시(✓ · ⊘ · `바뀜`)는 그대로 오른쪽 끝에 붙는다. 잇는 중에는 숨고 `연결 취소`만 남는다. `outdated` 카드의 바닥에도 `extra` 뒤, `확인` 앞에 `원문 그대로 넣기`(`secondary` `sm`)가 서고, 누르면 콜백을 부르고 카드를 닫는다.
- 숨은 단추는 이 자리를 가리키거나 초점이 들어오면(터치 화면은 늘) 드러난다. 짝인 글은 이 자리의 바깥에 있으므로, 부르는 쪽이 글을 가리킬 때 `revealed`를 켜면 가리킬 때와 똑같이 숨은 단추가 드러나고 쉴 때의 표시(✓ · ⊘)는 숨는다.
- 자리의 단추와 카드의 단추는 마우스로 눌러도 번역 편집기의 초점과 커서가 남는다. 카드는 열릴 때 초점을 가져가지 않고, 키보드로 카드에 들어왔을 때만 닫으면서 `바뀜` 단추로 초점을 돌린다.
- 이름(묶음)은 달지 않는다. 화면 읽기용 상태 이름은 `sourceStateLabel(state, excluded, labels)`(`미확인` · `확인함` · `원문 바뀜` · `번역 안 함`)로 부르는 쪽이 감싸는 묶음에 단다.

#### RemovedSourcePopover

이어 둔 원문 블록이 지워진 번역 블록에 서는 `원문 삭제` 단추와 그 카드다. 스토리: `removed-source-popover.stories.tsx`.

- 단추는 `danger` `xs` 버튼(`원문 삭제`)이다. 누르면 `FieldSource` · `SourceMargin`의 원문 카드와 같은 판(`popover` 바탕에 `data-monti-surface="popover"`, 테두리 없음, `shadow-float`, 사방 16px 여백, `around-3` 모서리, 폭 352px)이 단추 위(`side="top"` · 왼쪽 맞춤)에 열린다.
- 머리: `danger` `control` 600 제목 `연결했던 원문이 삭제되었어요`(카드의 이름)와 끝의 `×`(`닫기`, 24px `quiet`). `×`는 아무것도 고르지 않고 닫는다.
- 몸: 지워진 이전 원문이 상자 · 면 · 테두리 · 줄 이름 없이 판 위에 `danger` `body` 글자의 취소선으로 선다. 넘치면 원문 카드처럼 448px까지 자라고 제 안에서 스크롤한다.
- 바닥: 오른쪽 끝에 `번역 유지`(`secondary` `sm`)와 `번역 삭제`(`danger` `sm`)가 이 차례로 서고, 열리면 초점은 `×`나 `번역 삭제`가 아니라 `번역 유지`에 선다. 어느 쪽을 눌러도 콜백을 부르고 닫힌다. `open` · `defaultOpen` · `onOpenChange`로 바깥이 정할 수도 있다.

### Monti

#### MontiLauncher

상태 줄 오른쪽 끝에서 Monti 창을 여닫는 버튼이다. 스토리: `monti-launcher.stories.tsx`.

- 높이 32px, `control` 모서리, 안쪽 여백 앞 8 · 뒤 10px, `label` 단계 600이다. 움직이는 눈(`state`), `Monti` 글자, 답을 기다리는 수의 배지(`badgeCount`: 남은 제안 + 승인 요청)가 나란히 선다. 배지는 16px `brand` 원에 `on-brand` `caption` 숫자이고, 99를 넘으면 `99+`다.
- 가리키면 `state-layer`가 덮인다. 창이 열려 있으면(`active`) `selected` 바탕에 `aria-pressed`로 알린다.

#### AiChatPanel

Monti 창이다. `FloatingPanel`(`floating`, `md`) 위에 머리 줄, 대화 칸, 보내기 칸이 선다. 스토리: `ai-chat-panel.stories.tsx`.

- 머리 줄은 아이콘 없이 대화 이름(`새 대화` 또는 주제)만 두고, 오른쪽에 지난 대화 · 새 대화 · 크게 보기 · 닫기(28px 투명 아이콘 버튼)가 선다.
- `empty`면 가운데에 숨 쉬는 Monti(`MontiMotion` `logo`, `lg`), 인사(`heading`), 설명(흐린 `body`)이 서고, 그 아래 첫 질문 제안 버튼(32px, 흰 판 바탕, `label` 단계)이 선다.
- `thinking`이면 대화 끝에 ThinkingIndicator가 선다. `footer`에는 ChatInput을 둔다. 글 · 한 일 · 승인 상자 · 생각 칩 · 보내기 칸은 모두 창 끝에서 12px인 한 세로줄에 선다.
- `view`를 주면 대화 대신 그것이 본문을 채운다(지난 대화 목록 · 불러오는 중 · 불러오지 못한 안내, 안쪽 여백 좌우 20 · 위아래 16px). 지난 대화를 보는 동안(`historyOpen`) 지난 대화 버튼이 눌린 채 선다.

#### ChatThread · ChatItem · ChatMessage · ChatQueued · ChatMarker · ChatAttachment

대화 칸과 그 안의 줄들이다. 스토리: `chat-thread.stories.tsx`.

- `ChatThread`는 놓인 자리를 다 채우고 제 안에서 스크롤한다(안쪽 여백은 `ChatItem`의 4px을 더해 좌우 12px, 줄 사이 16px). 새 글을 따라 내려가다 사람이 위로 올려 보면 멈추고, 아래에서 멀어지면 가운데 아래에 32px 둥근 `최신 메시지로` 버튼이 뜬다. 직접 자식은 모두 `ChatItem`이다. `column`이면 넓은 화면 가운데의 620px 한 단에 선다(에이전트 페이지).
- `ChatItem`은 한 줄을 감싸고 초점 고리가 잘리지 않게 4px 안쪽 여백을 둔다. `ChatThread`의 `anchorId`에 지금 차례를 연 사람의 글 id 하나를 준다. 답이 흘러드는 동안 그 글이 화면에 머문다. `AiChatPanel`과 `SuggestionCard`는 같은 `anchorId`를 대화 칸에 넘긴다.
- `ChatMessage`의 `from="user"`는 오른쪽에 서는 뒤집힌 판(먹색) 말풍선이다(최대 폭 80%, `rounded-block`, 안쪽 여백 좌우 14 · 위아래 8px). `from="assistant"`는 말풍선 없이 승인 상자와 같은 세로줄에 서는 글이다. 얼굴과 이름은 없다. `before`에는 AI가 한 일(Trace), `after`에는 코드와 승인 상자가 선다.
- `ChatQueued`는 AI가 일하는 동안 보낸 글이다. 내 말풍선 아래에 `대기 중`과 보내지 않기 `×`가 붙는다.
- `ChatMarker`는 대화 사이의 알림 줄(흐린 `label`)이다. `variant`는 `default`, `separator`(양옆 가는 선과 가운데 글), `border`(아래 선)다.
- `ChatAttachment`는 붙인 파일 한 장이다. 흰 판 바탕, `line` 테두리, 모서리 `rounded-around-1.5`에 32px 아이콘 칸이 선다. `state`는 `idle`(점선 테두리), `uploading` · `processing`(이름이 숨 쉬듯 깜빡임), `error`(다른 오류와 같은 `danger-soft` 면 + `danger-line` 테두리, 아이콘 칸은 흰 판 바탕에 빨간 아이콘, 보조 문구 빨강), `done`이다.

#### ChatMarkdown

AI의 답에 든 마크다운을 그린다. `ChatMessage` 안에 둔다. 스토리: `chat-markdown.stories.tsx`.

- 제목은 `heading-lg` · `heading` 두 단계, 목록 · 인용 · 표 · 코드(CodeBlock) · 굵게 · 기울임 · 취소선 · 링크를 그린다. 글이 흘러드는 중이라 덜 닫힌 서식도 그대로 그린다.
- HTML을 만들어 넣지 않는다. 답에 든 HTML은 쓴 글자 그대로 보이고, 그림은 불러오지 않고 링크로만 남으며, `http(s)` · `mailto` · `#` · `/` 밖의 주소는 링크가 되지 않는다. 링크 속 링크나 그림은 바깥 링크 하나로 그린다.

#### ConversationList · ConversationListItem

지난 대화 목록이다. 에이전트 페이지의 옆 단과 Monti 창이 같이 쓴다. 스토리: `conversation-list.stories.tsx`.

- 한 줄(36px)에 대화 이름(`label`)과 오른쪽 끝의 흐린 시각(`caption`)이 선다. 지금 연 대화는 `selected` 바탕에 600이다. 목록이 좌우로 10px 나와 서서 글자가 제목과 같은 세로줄에서 시작한다.
- `onDelete`가 있으면 줄을 가리키거나 키보드 초점이 들어왔을 때만 시각 자리에 지우기 버튼(24px)이 뜨고, 우클릭 메뉴에도 지우기가 선다.

#### ChatInput · ChatPicker

AI에게 보내는 칸과, 그 `+`로 여는 붙일 것 고르기다. 스토리: `chat-input.stories.tsx`.

- `ChatInput`은 테두리 없는 판 한 장이고 모서리는 `rounded-around-2.5`다. 틀 위(Monti 창)에서는 흰 판(`block`), 흰 판 위(에이전트 페이지)에서는 채운 면(`fill`)이다. 놓인 바탕은 스스로 안다. 칸은 가리켜도 바뀌지 않고, 안의 버튼만 반응한다. 바깥 초점 고리는 글 칸이나 보내기 버튼에 초점이 있을 때만 서고, 도구 버튼은 제 고리를 그린다.
- 글 칸은 `body` 단계로 최소 44px에서 192px까지 자란다. Enter로 보내고 Shift+Enter로 줄을 바꾼다. 한글처럼 조합 중인 글자의 Enter는 보내지 않는다. 자리 글은 `부탁하기`다.
- 아래 줄에는 왼쪽에 `toolbar`, 그 오른쪽에 `model`(ModelMenu), 끝에 32px `primary` 보내기 버튼(`ArrowUp`, 빈 글이면 꺼짐)이 선다. `streaming`이면 보내기 자리에 먹색 멈추기 버튼(24px 그림 가운데 12px 네모)이 서고, `allowQueue`면 그 앞에 보내기 버튼이 남아 대기열로 보낸다.
- 글 칸 위에 `attachments`(ChatAttachment 가로 줄)와 `context`(붙인 것의 Chip, 하나는 144px에서 말줄임)가 선다.
- `ChatPicker`는 위로 여는 떠 있는 판(폭 288px, 모서리 `rounded-around-1.5`)이다. 맨 위 찾기 칸, 글과 미디어 목록(34px 줄에 아이콘 · 제목 · 종류), 맨 아래 `파일 올리기` 줄이 선다. 찾는 것이 없으면 `찾는 것이 없어요`가 선다.

#### ModelMenu

보내기 칸의 모델 고르기다. 보내기 버튼 바로 왼쪽의 28px 투명 버튼(`Sonnet 5.5 ⌄`)을 누르면 위로 열리고 버튼 끝에 맞춘다. 스토리: `model-menu.stories.tsx`.

- 판(폭 240px)에는 맨 위 찾기 칸, 기본값 줄, 회사마다 하위 메뉴 한 줄이 서고, 지금 모델 끝에 체크가 선다. 찾기 칸에 치면 회사 구분 없이 맞는 모델만 늘어서고 회사 이름이 끝에 흐리게 선다. 찾기 칸의 키는 메뉴로 넘기지 않는다(Escape만 넘긴다).
- `thinking`을 주면 맨 아래에 생각 깊이 슬라이더가 선다. 20px 둥근 홈(`fill-hover`) 위에 고른 단계까지 찬 홈(`tonal`), 단계 점(`on-tonal-soft`), 고른 점(`on-tonal`)이 선다. 누르거나 끌거나 화살표 키로 옮긴다.

#### ProposalCard

글을 고치자는 제안에 답하는 자리다. 채팅에 글마다 카드 하나가 서고, 글 설정과 본문의 제안을 함께 담는다. 한꺼번에 답하는 버튼은 이 카드에만 있다. 스토리: `proposal-card.stories.tsx`.

- 카드는 흰 판(`block`), 모서리 `rounded-around-3`, 글은 카드 끝에서 16px다. 머리 줄에는 눈(답할 것이 남은 동안만), 글 이름(`menu` 600), `onOpen`이 있으면 작은 `↗`가 서고 이름을 누르면 그 글로 간다.
- 줄에는 바뀌는 곳의 이름(80px, 흐린 `label`), 비교(`body`), 체크박스가 선다. 본문 줄은 `line-soft` 선 아래에 모이고, 이름 대신 본문과 같은 빨간 번호가 서서 글이 더 넓게 보인다.
- 글은 한 줄로 줄이고, 잘린 줄에만 펼치기 화살표가 선다. 바뀐 곳이 뒤쪽에 있으면 `short`로 그 둘레만 보인다.
- 버튼은 체크한 것에만 듣는다. 둘 이상을 모두 고르면 `모두 거절` · `모두 수락`, 그 밖에는 `1개 수락`처럼 센다. 하나도 고르지 않으면 꺼진다. 답하고 나면 남은 것이 다시 모두 체크된다.
- 답한 줄에는 체크박스 대신 ✓ 또는 ×와 남은 값이 선다. 다 답하면 눈과 버튼이 사라진다.
- 제안이 처음부터 하나면 체크박스 없이 글을 다 펼쳐 둔다.

#### ToolApprovalCard

만들기 · 발행 · 지우기처럼 한 번에 실행할 일의 대화 속 승인 상자다. 글의 내용을 고치는 일은 ProposalCard가 맡는다. AI의 요청 하나에 상자 하나이고, 여러 요청을 한 목록으로 묶지 않는다. 스토리: `tool-approval-card.stories.tsx`.

- 테두리와 그림자가 없는 판 한 장이고 모서리는 `rounded-around-3`다. 틀 위(Monti 창)에서는 흰 판(`block`)에 `line-soft` 줄, 흰 판 위(에이전트 페이지)에서는 채운 면(`fill`)에 `line` 줄이다. 놓인 바탕은 스스로 안다.
- 머리 줄(44px)에는 눈(답하기 전에만)과 물음(`label` 500)만 서고, `onOpen`이 있으면 끝에 `보기 ↗`(24px 투명 버튼)가 서서 대상 글로 간다.
- 본문은 윗선 아래에 좌우 12 · 위아래 10px 안쪽 여백으로 선다. 맨 위에 대상(`body` 600, 길면 줄을 바꿔 다 보인다), 8px 아래에 언어 · 바뀌는 값 같은 내용(`DetailList`)이 온다. 버튼 줄(52px)은 왼쪽에 흐린 `caption` 덧말, 오른쪽에 `거절`(투명)과 `승인`(`primary`, 28px)을 둔다. `danger`면 승인이 빨간 글자 버튼이 된다. 덧말은 `남은 요청에도 답하면 보내요`처럼 물음과 대상에 없는 말일 때만 두고, 없으면 비운다.
- 답하기 전에는 눈과 글이 상자 끝에서 12px, 눈이 없는 답한 뒤에는 글이 모두 16px에 선다. 모서리의 버튼은 버튼 상자로 재서 두 변까지 같다: `보기`는 위 · 오른쪽 10px, 버튼 줄 끝은 아래 · 오른쪽 12px, 답한 뒤 누르는 줄은 위 · 왼쪽 6px다.
- 답한 뒤(`approved` · `rejected`)에는 한 줄로 접힌다. 물음 대신 한 일의 이름(흐린 `글 발행`)과 대상(600)이 서고 끝에 체크 또는 ×, `승인함` · `거절함`, 접기 화살표가 온다. 한 줄에 다 서지 못하면(Monti 창) 대상이 둘째 줄로 내려간다. 그 줄을 누르면 답한 내용을 다시 펼치고, 대상은 본문 맨 위로 옮겨 선다. 대상도 내용도 덧말도 없으면 펼칠 것이 없어 화살표 없이 글로만 선다.
- 답을 보내는 중이거나 아직 물어볼 때가 아니면(`disabled`) 두 버튼이 꺼진다. 여러 요청의 답을 함께 보낼 때 먼저 고른 답(`choice`)은 그 버튼이 `fill` 바탕과 체크로 서고, 보내기 전에는 바꿀 수 있다.

#### SuggestedText · SuggestionCard

본문 속 AI 제안과, 제안 하나를 두고 Monti와 대화하는 제안 창이다. 스토리: `suggestion.stories.tsx`.

- `SuggestedText`에서 지울 글은 흐린 글자에 빨간 취소선, 넣을 글은 밑줄 없는 `ai-text` 글자에 아주 옅은 빨강(`ai-soft`) 면을 깔고 서고, 끝에 `ai-text` 위첨자 번호(`label` 단계, 이름 `제안 N 보기`)가 붙는다. 넣을 글이 없으면 번호만 넣을 자리에 선다. 취소선부터 번호까지 어디를 눌러도 창이 열리고, 키보드 초점은 번호에만 선다. 창이 이 제안을 보고 있으면(`active`) 넣을 글의 면이 한 단계 짙은 `ai-fill`이 된다.
- `SuggestionCard`는 본문에서는 문단 아래 10px(`side="bottom"`), 글 설정에서는 아래 칸을 가리지 않게 패널 왼쪽(`side="left"`)에 뜬다. 글 설정에서는 이름 옆의 고리(`proposal.onOpen`)가 여는 버튼이다. 칸의 `거절 | 수락`은 창이 열려도 그대로 선다.
- 틀 바탕(`data-monti-surface="frame"`), 모서리 `rounded-around-3`, `shadow-float`, 폭 384px, 안쪽 여백 12px다.
- 머리 줄(28px)에는 눈, `‹ 1 / N ›`, 오른쪽에 `거절`(투명)과 `수락`(`primary`)이 선다. 차례는 본문과 글 설정의 제안을 한 줄로 센 것이고, 하나뿐이면 서지 않는다. 바닥에는 이어서 부탁하기 칸(32px, 흰 판 바탕)이 선다.
- 처음에는 이 두 줄뿐이다. 제안의 제목이나 이유, 바뀐 글은 적지 않는다. Monti는 제안마다 이유를 주지 않고, 바뀐 글은 바로 곁에 보인다. 부탁하면 두 줄 사이에 대화(`ChatItem` · `ChatMessage`)가 쌓이고, 320px를 넘으면 대화만 스크롤된다. `busy`면 대화 끝에 `생각하는 중`이 서고 수락과 입력이 꺼진다.
- Escape나 바깥 클릭으로 닫힌다.

#### Trace · TraceLine · TraceIcon · TraceTitle · TraceCollapsible · TraceCollapsibleTrigger · TraceCollapsibleContent

AI가 한 일(생각, 도구 실행, 읽은 글)을 줄 하나에 하나씩 보인다. 스토리: `trace.stories.tsx`.

- 줄은 상자 없이 16px 아이콘과 흐린 `caption` 글로 6px 사이에 쌓인다. 말은 `~요` 말투로 쓴다(`글 'API 키 넣기'를 읽었어요`). 줄들은 위에서 아래로 한 순서이고, 한 줄이 다른 줄을 품지 않는다.
- `Trace`에 `summary`를 주면 줄들을 한 줄(`한 일 3가지 · 4초`)로 접고, 누르면 펼친다. 승인을 기다리는 요청은 이 안에 두지 않는다.
- `TraceLine`의 `status="running"`은 지금 하는 일이고, ThinkingIndicator 칩에 눈과 함께 선다. `status="error"`는 빨간 글자다. 줄이 무언가를 하게 하려면 줄을 그 일의 버튼(`TraceCollapsibleTrigger`)이나 링크로 감싼다.
- `TraceCollapsibleContent`의 펼친 내용은 상자 없이 말과 같은 자리(앞 24px)에서 시작한다. 긴 출력은 `CodeBlock size="sm"`에 `maxHeight="sm"`으로, 실패한 출력은 `tone="error"`로 담는다.
