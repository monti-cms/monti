---
paths:
  - "packages/admin/**"
  - "packages/ui/**"
---

# Monti 프론트엔드 UI · 레이아웃 규칙

## 1. 구현 전 필수 확인 (AX)
1. 화면이나 부품을 짜기 전에 [`packages/ui/src/index.ts`](../../packages/ui/src/index.ts), [`docs/design/admin/design-components.md`](../../docs/design/admin/design-components.md), [`docs/design/admin/design.md`](../../docs/design/admin/design.md)를 먼저 읽어 기존 부품과 Semantic/Component 토큰을 재사용한다.
2. 목록 · 미디어 · 휴지통 · 도구 · 설정 화면은 반드시 `@monti-cms/ui`의 `PageShell` · `PageHeader` · `StatusBar` · `PageSection` 골격을 사용한다.
3. `@monti-cms/ui` 공개 컴포넌트에 `className`이나 `style` prop을 추가하지 않는다.
4. `packages/admin/src/`에서 토큰 영역 Tailwind 임의 대괄호 값(`bg-[#...]`, `p-[13px]`, `text-[13px]` 등), JSX `style={{ ... }}` 생값, 원시 HTML 폼 컨트롤(`<button>`, `<input>` (`type="file"` 제외), `<select>`, `<textarea>`)은 `agent-guard/design-lint.mjs`가 차단한다.

## 2. 반복되는 CSS 레이아웃 실패 패턴 (WRONG / RIGHT)

| 상황 | WRONG | RIGHT |
|---|---|---|
| 요소 배치 | `position: absolute`와 고정 px로 나란히 배치 | 거시 영역은 CSS Grid, 단일 축 정렬은 Flexbox + 부모 `gap` 토큰(`4px` 배수) |
| Flex/Grid 내부 긴 텍스트 | `flex` 자식에서 `min-w-0` 누락으로 가로 넘침 유발 | 자식에 `min-w-0` + `truncate` 또는 줄바꿈 명시 |
| 전체 화면 높이 | `h-screen` / `100vw` 사용(모바일 툴바 점프 · 가로 스크롤) | `h-dvh`, `w-full` 사용 |
| 모달 · 팝오버 · 메뉴 | 수동 `position: fixed` + 임의 `z-index` 경쟁 | `@monti-cms/ui`의 `Dialog` · `ConfirmDialog` · `Popover` · `DropdownMenu` 사용 |
| 클릭 영역 · 아이콘 정렬 | 작은 텍스트/아이콘 버튼이 `24px` 미만 | `Button` 크기(`xs` 24px 이상) 또는 `after:absolute` 히트 영역 확장 |
| 숫자 · 슬러그 표기 | 기본 비례 글꼴로 카운트·날짜가 흔들림 | 카운트·날짜는 `tabular-nums`, 슬러그·코드는 `font-mono` |

## 3. 브라우저 검증 (Evaluator)
- 스크린샷 눈대중만 보지 말고 `chrome-devtools` MCP의 `get_css_styles`로 실제 계산된 `padding` · `gap` · `font-size` · `line-height` · `color`를 확인한다.
- 프롬프트 2~3회 안에 수렴하지 않는 1~2px 미세 조정은 주변 레이아웃을 통째로 다시 쓰지 말고 오너 리뷰(`agentation`)로 넘긴다.
