import { createCn, validators } from "cn/config";

/** Monti 글자 단계(`text-type-*`). 색 토큰 `text-ink`와 같은 `text-` 접두사라 크기 묶음으로 따로 알려 준다. */
const TYPE_STYLES = [
	"title",
	"heading-lg",
	"heading",
	"body",
	"control",
	"menu",
	"label",
	"caption",
	"prose-h1",
] as const;

/**
 * 클래스를 잇고 충돌을 푼다(shadcn의 `cn`). Monti 이름(`text-type-control`, `shadow-float`, `rounded-control`,
 * `rounded-around-2`)을 크기·그림자·모서리 묶음으로 알려 줘야 `text-ink`와 함께 써도 한쪽이 지워지지 않는다. ui 안에서만 쓴다.
 */
export const cn = createCn({
	extend: {
		theme: {
			text: TYPE_STYLES.map((style) => `type-${style}`),
			shadow: ["float"],
			radius: ["mark", "control", "block"],
		},
		classGroups: {
			rounded: [{ rounded: [{ around: [validators.isNumber], inside: [validators.isNumber] }] }],
			px: [{ px: [{ label: [validators.isNumber] }] }],
		},
	},
});

/**
 * 키보드 초점 고리. 또렷한 1px 초점 외곽선(`outline-focus`)과 3px 은은한 헤일로(`ring-3`)로 버튼·컨트롤·입력칸이 같은 결을 쓴다.
 * Base UI는 꺼진 탭·라디오·체크박스에 native disabled 대신 `data-disabled`를 달아 초점이 닿을 수 있으므로, 꺼진 컨트롤에는 그리지 않는다.
 * 고리를 끄는 쪽도 같은 변형 사슬(`focus-visible:not-data-disabled:outline-none focus-visible:not-data-disabled:ring-0`)을 써야 `cn`이 이것을 갈아 끼운다.
 */
export const focusRing =
	"focus-visible:not-data-disabled:outline-1 focus-visible:not-data-disabled:outline-solid focus-visible:outline-offset-0 focus-visible:outline-focus focus-visible:not-data-disabled:ring-3 focus-visible:not-data-disabled:ring-focus/16 dark:focus-visible:not-data-disabled:ring-focus/24";

/** 입력칸·선택칸(`border border-transparent bg-fill`)용 초점. 1px `border-focus` + 3px 헤일로로 `focusRing`과 같은 무게를 맞춘다. 면은 쉴 때 색 그대로라 안에 놓인 흰 태그가 묻히지 않는다. */
export const fieldFocus =
	"focus-visible:border-focus focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24";

/** 입력칸 · 선택칸의 오류. 옅은 빨간 면 · 빨간 테두리 · 빨간 값 글자가 서고, 초점을 받으면 같은 초점 모양이 빨간 색으로 선다. */
export const fieldInvalid =
	"aria-invalid:tone-danger aria-invalid:text-danger aria-invalid:not-focus-visible:border-danger-line";

/** 꺼진 글 칸. 고칠 수 없어도 값은 읽어야 하므로 흐리지 않고, 면을 낮추고 글자를 `ink-soft`로 쓴다(어두운 떠 있는 판에서도 대비 4.5 이상). */
export const fieldDisabled =
	"disabled:cursor-not-allowed disabled:bg-fill/60 disabled:text-ink-soft dark:disabled:placeholder:text-ink-soft";

/** 입력칸 묶음(`InputGroup` · 태그 칸)의 오류. 안의 칸이 오류이면 바깥 상자가 `fieldInvalid`와 같은 면 · 테두리 · 글자색이 된다(글자색에서 `state-layer`의 색이 나온다). */
export const fieldGroupInvalid =
	"has-aria-invalid:tone-danger has-aria-invalid:text-danger has-aria-invalid:not-has-focus-visible:border-danger-line";

/** 입력칸 묶음(`InputGroup` 등)용 초점. 안의 칸이 초점을 받으면 바깥 상자가 `fieldFocus`와 같은 고리를 그린다. */
export const fieldGroupFocus =
	"has-focus-visible:border-focus has-focus-visible:ring-3 has-focus-visible:ring-focus/16 dark:has-focus-visible:ring-focus/24";

/** 두 번 누르기의 두 번째를 버린다. 답하면 같은 자리에 다음에 답할 것이 서는 버튼에 쓴다. 없으면 보지도 않은 것까지 답하게 된다. */
export const firstClick = (run: () => void) => (event: { detail: number }) => {
	if (event.detail <= 1) run();
};
