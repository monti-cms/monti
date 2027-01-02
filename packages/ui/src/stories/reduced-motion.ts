/** 문서의 모든 움직임 줄이기 조건(CSS와 `matchMedia`)을 켜거나 끈 것처럼 바꾸고, 되돌리는 함수를 준다. */
export function emulateReducedMotion(isReduced: boolean): () => void {
	const undo: (() => void)[] = [];
	const emulated = (query: string) => (query.includes("no-preference") !== isReduced ? "all" : "not all");
	const visit = (rules: CSSRuleList) => {
		for (const rule of rules) {
			if (rule instanceof CSSMediaRule && rule.media.mediaText.includes("prefers-reduced-motion")) {
				const { mediaText } = rule.media;
				rule.media.mediaText = emulated(mediaText);
				undo.push(() => {
					rule.media.mediaText = mediaText;
				});
			}
			if ("cssRules" in rule) visit(rule.cssRules as CSSRuleList);
		}
	};
	for (const sheet of document.styleSheets) {
		// 다른 출처의 글꼴 스타일시트는 규칙을 읽을 수 없다.
		if (!sheet.href || new URL(sheet.href).origin === location.origin) visit(sheet.cssRules);
	}
	const { matchMedia } = window;
	window.matchMedia = (query) =>
		matchMedia.call(window, query.includes("prefers-reduced-motion") ? emulated(query) : query);
	undo.push(() => {
		window.matchMedia = matchMedia;
	});
	return () => {
		for (const restore of undo) restore();
	};
}

/**
 * 움직임 자체를 보는 스토리의 `beforeEach`. 브라우저 테스트는 움직임 줄이기를 켜고 돌므로 이 스토리에서만 끈다.
 * 사람이 보는 Storybook에서는 아무것도 바꾸지 않는다. 보는 사람의 설정을 지키고, 문서 쪽의 다른 스토리까지 바꾸지 않는다.
 */
export const withMotion = () => (import.meta.env.MODE === "test" ? emulateReducedMotion(false) : undefined);

/** 움직임 줄이기가 켜졌는지. 움직임 도중을 보는 단언만 건너뛰고 `play`의 나머지는 끝까지 보여 줄 때 쓴다. */
export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
