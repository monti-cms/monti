// 움직임 도중을 보는 스토리의 도구. `@monti-cms/ui`의 `src/stories/reduced-motion.ts`와 같은 방식이다(ui는 스토리 도구를 내보내지 않는다).

/** 문서의 움직임 줄이기 조건(CSS와 `matchMedia`)을 꺼진 것처럼 바꾸고, 되돌리는 함수를 준다. */
function emulateMotion(): () => void {
	const undo: (() => void)[] = [];
	const emulated = (query: string) => (query.includes("no-preference") ? "all" : "not all");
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
 * 움직임 도중을 보는 스토리의 `beforeEach`. 브라우저 테스트는 움직임 줄이기를 켜고 돌므로 이 스토리에서만 끈다.
 * 사람이 보는 Storybook에서는 보는 사람의 설정을 그대로 둔다.
 */
export const withMotion = () => (import.meta.env.MODE === "test" ? emulateMotion() : undefined);

/** 움직임 줄이기가 켜졌는지. 움직임 도중을 보는 단언을 가를 때 쓴다. */
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
