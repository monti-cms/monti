/** JSX 이름의 첫 글자가 될 수 있는 것. */
const NAME_START = /^[\p{ID_Start}$_]/u;

/** 블록 · 마크의 `type`을 JSX 태그 이름으로 바꾼다(`code-group` · `codeGroup` → `CodeGroup`). */
export function componentName(type: string): string {
	const name = type
		.split(/[^\p{ID_Continue}$]+/u)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join("");
	return NAME_START.test(name) ? name : `_${name}`;
}

/** 소문자로 시작하는 태그(`div`)는 컴포넌트가 아니라 HTML 요소다. */
export function isHtmlName(name: string): boolean {
	return /^[a-z][\w-]*$/.test(name);
}
