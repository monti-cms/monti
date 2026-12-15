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

/** 입력칸·선택칸(`border border-transparent bg-fill`)용 초점. 1px `border-focus` + 3px 헤일로로 `focusRing`과 같은 무게를 맞춘다. */
export const fieldFocus =
	"focus-visible:border-focus focus-visible:bg-block focus-visible:ring-3 focus-visible:ring-focus/16 dark:focus-visible:ring-focus/24";

/** 입력칸 · 선택칸의 오류. 옅은 빨간 면 · 빨간 테두리 · 빨간 값 글자가 서고, 초점을 받으면 같은 초점 모양이 빨간 색으로 선다. */
export const fieldInvalid =
	"aria-invalid:tone-danger aria-invalid:text-danger aria-invalid:not-focus-visible:border-danger-line";

/** 입력칸 묶음(`InputGroup` · 태그 칸)의 오류. 안의 칸이 오류이면 바깥 상자가 `fieldInvalid`와 같은 면과 테두리가 된다. 값 글자의 빨강은 안의 칸이 단다. */
export const fieldGroupInvalid =
	"has-aria-invalid:tone-danger has-aria-invalid:not-has-focus-visible:border-danger-line";

/** 입력칸 묶음(`InputGroup` 등)용 초점. 안의 칸이 초점을 받으면 바깥 상자가 `fieldFocus`와 같은 고리를 그린다. */
export const fieldGroupFocus =
	"has-focus-visible:border-focus has-focus-visible:bg-block has-focus-visible:ring-3 has-focus-visible:ring-focus/16 dark:has-focus-visible:ring-focus/24";

/**
 * 입력칸 묶음의 마우스 올림. 안에 놓인 것(버튼 · 칩 · 붙인 파일)을 가리킬 때는 그것만 반응하고 묶음은 가만히 있다.
 * CSS의 `:hover`는 안쪽을 가리켜도 바깥에 함께 켜지므로, 묶음마다 `hover:`를 따로 쓰지 않고 이것을 쓴다.
 */
export const fieldGroupHover =
	"hover:not-has-focus-visible:not-has-[:is(button,[data-slot=chip],[data-slot=combobox-chip],[data-slot=attachment]):hover]:bg-fill-hover";
