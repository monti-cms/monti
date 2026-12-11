/** 주소로 가는 버튼: Base UI 버튼을 같은 모양의 `<a>`로 그리게 하는 props. 말은 버튼의 children이 링크 안에 넣는다. */
export function linkProps(href: string | undefined) {
	if (href === undefined) return {};
	// biome-ignore lint/a11y/useAnchorContent: 버튼의 children이 링크 안에 들어간다.
	return { nativeButton: false, render: <a href={href} /> };
}
