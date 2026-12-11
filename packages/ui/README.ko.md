# @monti-cms/ui

Monti의 조합 부품: 대화상자(와 확인 대화상자), 툴팁, 배너, 빈 화면. `@monti-cms/shared-ui`의 부품과 `--monti-*` 토큰으로만 만들어서, 자기 값 없이 밝은/어두운 테마와 깊이 단계(L0/L1/L2)를 그대로 따른다.

```ts
import "@monti-cms/ui/ui.css"; // shared-ui 부품 스타일도 함께 들어온다
import { ConfirmDialog, EmptyState } from "@monti-cms/ui";
```

새 토큰 위에서 처음부터 다시 만들었다. 이전 구현은 가져오지 않았다.
