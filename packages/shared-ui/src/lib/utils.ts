import { createCn } from "cn/config";

/** Monti 글자 단계(`text-type-*`). 색 토큰 `text-ink`와 같은 `text-` 접두사라 크기 묶음으로 따로 알려 준다. */
const TYPE_STYLES = ["title", "heading", "body", "control", "menu", "chip", "label", "caption"] as const;

/**
 * 클래스를 잇고 충돌을 푼다(shadcn의 `cn`). Monti 이름(`text-type-control`, `shadow-1`, `rounded-control-sm`)을
 * 크기·그림자·모서리 묶음으로 알려 줘야 `text-ink`와 함께 써도 한쪽이 지워지지 않는다. shared-ui 안에서만 쓴다.
 */
export const cn = createCn({
	extend: {
		theme: {
			text: TYPE_STYLES.map((style) => `type-${style}`),
			shadow: ["1", "2"],
			radius: ["control-sm"],
		},
	},
});

/**
 * 키보드 초점 고리. 그림자(`shadow-1`/`shadow-2`)와 겹치지 않도록 box-shadow가 아닌 outline으로 그린다.
 * Base UI는 꺼진 탭·라디오·체크박스에 native disabled 대신 `data-disabled`를 달아 초점이 닿을 수 있으므로, 꺼진 컨트롤에는 그리지 않는다.
 * 고리를 끄는 쪽도 같은 변형 사슬(`focus-visible:not-data-disabled:outline-none`)을 써야 `cn`이 이것을 갈아 끼운다.
 */
export const focusRing =
	"focus-visible:not-data-disabled:outline-2 focus-visible:not-data-disabled:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus";
