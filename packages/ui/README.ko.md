# @monti-cms/ui

Monti의 조합 부품: 대화상자(와 확인 대화상자), 툴팁, 배너, 빈 화면, 토스트, 사이드바, 검색칸, 일괄 작업 막대, 언어 표시, 떠 있는 패널, 편집 화면 윗줄. shadcn/ui(base-nova, Base UI)의 짜임을 따르고 `@monti-cms/shared-ui`의 Monti 테마가 주는 Tailwind v4 유틸리티로만 모양을 내서, 자기 값이나 스타일시트 없이 밝은/어두운 테마와 깊이 단계(L0/L1/L2)를 그대로 따른다. shared-ui처럼 `className`·`style`은 받지 않는다.

```css
/* 앱 스타일시트: Monti 테마와 이 부품들이 쓰는 클래스 */
@import "@monti-cms/ui/theme.css";
```

```ts
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

`pnpm --filter @monti-cms/ui storybook`(포트 6009)으로 부품마다 문서 한 장과 상태들을 밝은/어두운 테마로, 화면 미리보기 두 장(목록 · 설정)과 함께 본다.
