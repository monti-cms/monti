# `@monti-cms/shared-ui`

Monti 디자인 시스템: 토큰과 그 위에 세운 부품(밑바탕은 Base UI, 아이콘은 Lucide). 승인된 시안으로 처음부터 다시 만들었다. 이전 구현은 없다.

디자인 시스템은 `docs/acceptance`에서 제외된다(소유자 결정). 그래서 인수 조건이 없다.

## 토큰

원본 둘, 생성기 하나(`scripts/build-tokens.ts`):

- `tokens/base.json`: 뜻 없는 원본 값. 밝은·어두운 팔레트(깊이 단계별 어두운 채움 표 포함), 모서리 반지름 단계(5 6 7 8 9 11 12 14 15 16 20), 깊이 L0/L1/L2와 그림자, Pretendard 글자 단계, 간격(4px 격자), 컨트롤 크기.
- `tokens/semantic.json`: 값이 무엇을 위한 것인지(`surface-*`, `field`, `button`, `chip`, `border`, `divider`, `ink`, `label`, `muted`, `primary`, `ai-text`, `focus-ring`, `error`, `hover`, `selected`, 반지름·글자 역할). 원본 토큰을 가리키는 참조로 쓴다. `light`, `dark`, 그리고 깊이 단계마다 한 칸 밝아지는 채움인 `dark-level`.

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # styles/base.css, styles/semantic.css, tokens/tokens.json
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: 산출물이 최신이고 글자 대비가 지켜진다
```

어두운 쪽은 조상 어디든 `.dark` 또는 `[data-theme="dark"]`다. 면은 `data-monti-level="0|1|2"`로 깊이를 정한다. 어두운 쪽에서 입력칸·보조 버튼·칩·AI 글자는 그 면보다 밝은 채움(1.35:1 이상)으로 바뀐다. 밝은 쪽은 단계마다 같다.

**AI 글자.** AI가 채운 값은 값 글자 자체를 `--monti-ai-text`로 칠해 보인다(밝은 쪽 `#c8231f`, 어두운 쪽은 단계마다 `#fc7266`, `#ff8477`, `#ff9a8c`로 그 단계 채움 위에서 4.5:1을 지킨다). 밑줄·번짐·배경은 쓰지 않는다. `scripts/check-contrast.ts`는 어떤 면·채움 위에서든 글자 대비가 기준 아래면 실패한다.

시안이 정하지 않은 값은 파생했다: 밝은 쪽 `chip-hover`, `primary-hover`, 어두운 2단계의 오류 글자.
