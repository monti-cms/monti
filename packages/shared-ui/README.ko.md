# `@monti-cms/shared-ui`

Monti 디자인 시스템: 토큰과 그 위에 세운 부품(밑바탕은 Base UI, 아이콘은 Lucide). 승인된 시안으로 처음부터 다시 만들었다. 이전 구현은 없다.

디자인 시스템은 `docs/acceptance`에서 제외된다(소유자 결정). 그래서 인수 조건이 없다.

## 토큰

원본 둘, 생성기 하나(`scripts/build-tokens.ts`):

- `tokens/base.json`: 뜻 없는 원본 값. 밝은·어두운 팔레트(깊이 단계별 어두운 채움 표 포함), 모서리 반지름 단계(5 6 7 8 9 11 12 14 15 16 20), 깊이 L0/L1/L2와 그림자, Pretendard 글자 단계, 간격(4px 격자), 컨트롤 크기.
- `tokens/semantic.json`: 값이 무엇을 위한 것인지(`surface-*`, `field`, `button`, `chip`, `border`, `divider`, `ink`, `label`, `muted`, `primary`, `ai-text`, `focus`, `error`, `hover`, `selected`, 반지름·글자 역할). 원본 토큰을 가리키는 참조로 쓴다. `light`, `dark`, 그리고 깊이 단계마다 한 칸 밝아지는 채움인 `dark-level`.

```sh
pnpm --filter @monti-cms/shared-ui tokens:build   # styles/base.css, styles/semantic.css, styles/theme.css, tokens/tokens.json
pnpm --filter @monti-cms/shared-ui tokens:check   # CI: 산출물이 최신이고 글자 대비가 지켜진다
```

어두운 쪽은 조상 어디든 `.dark` 또는 `[data-theme="dark"]`다. 면은 `data-monti-level="0|1|2"`로 깊이를 정한다. 어두운 쪽에서 입력칸·보조 버튼·칩·AI 글자는 그 면보다 밝은 채움(1.35:1 이상)으로 바뀐다. 밝은 쪽은 단계마다 같다.

**AI 글자.** AI가 채운 값은 값 글자 자체를 `--monti-ai-text`로 칠해 보인다(밝은 쪽 `#c8231f`, 어두운 쪽은 단계마다 `#fc7266`, `#ff8477`, `#ff9a8c`로 그 단계 채움 위에서 4.5:1을 지킨다). 밑줄·번짐·배경은 쓰지 않는다. `scripts/check-contrast.ts`는 어떤 면·채움 위에서든 글자 대비가 기준 아래면 실패한다.

시안이 정하지 않은 값은 파생했다: 밝은 쪽 `chip-hover`, `primary-hover`, 어두운 2단계의 오류 글자.

## Tailwind 테마

`styles/theme.css`(생성물)는 토큰, 표준 Tailwind v4, `tw-animate-css`를 가져온다. 간격·글자 크기·굵기는 Tailwind 기본을 쓴다(`h-8`, `px-3`, `gap-2`, `text-sm`). 색·모서리·그림자·글꼴은 Monti 것만 있다: `--color-*: initial`이 기본 팔레트를 지워서 `bg-blue-500`이나 `bg-background` 같은 shadcn 이름은 아무것도 만들지 않는다. 색 이름은 의미 토큰 하나뿐이다(`bg-surface-0`, `bg-field`, `text-ink`, `text-label`, `border-border`, `outline-focus` 등). 여기에 `shadow-1`/`shadow-2`, Monti 모서리, `text-type-*` 글자 역할이 더해진다. 쓰는 쪽은 `@monti-cms/shared-ui/theme.css`를 가져온다. 이 테마는 이 패키지의 `src`도 함께 훑는다(`@source`).

키보드 초점은 `:focus-visible`에서 `outline-2 outline-offset-2 outline-focus`로 그린다. box-shadow를 쓰지 않으니 `shadow-1`/`shadow-2`나 고른 칸의 채움과 겹치지 않는다.

## 부품

부품은 `src/components/ui/`의 shadcn/ui(`base-nova`, `--base base`: 밑바탕 Base UI, 아이콘 Lucide)다. Base UI 구조, 위치 잡기, 키보드 연결은 그대로 두고 색·높이·모서리·종류만 Monti로 옮겼다. 그 위에 지은 Monti 부품(`SplitButton`, `SecretInput`, `SegmentedControl`, `Chip`, `StatusDot`, `AiText`, `Icon`, 로고와 그 Lottie 움직임 `MontiMotion` · `ThinkingIndicator`)은 `src/primitives/`에 있다. 움직임은 `lottie-web`과 상태마다의 JSON(`src/assets/lottie/`)을 붙을 때에만 불러오고, 서버와 `prefers-reduced-motion: reduce`에서는 멈춘 로고를 보인다. 공개 부품은 `className`·`style`을 받지 않는다. 모양은 `variant`와 `size`로 고른다. `components.json`은 shadcn 설정을 적어 둔 것이다. 패키지를 소스 그대로 가져다 쓰므로, CLI로 더한 파일은 상대 경로 `.tsx` 가져오기로 고쳐 써야 한다.

Storybook(`storybook`, `build-storybook`)은 부품마다 이야기 파일 하나와 저절로 만든 문서 쪽(`@storybook/addon-docs`)을 두고, 밝게·어둡게 컴포넌트 시트를 함께 둔다.
