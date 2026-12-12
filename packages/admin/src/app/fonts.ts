import pretendard from "pretendard/dist/web/variable/woff2/PretendardVariable.woff2?url";

// 데모 앱의 글꼴: 토큰의 글꼴 이름(`Monti Pretendard`)으로 @font-face를 건다. 사이트는 자기 글꼴을 건다.
// Pretendard는 ascent · descent를 덮어써서 고정 높이 상자 안에서 글자가 가운데에 선다(.storybook/fonts.ts와 같다).

const face = (family: string, range = "") =>
	`@font-face{font-family:"${family}";font-style:normal;font-weight:45 920;font-display:swap;` +
	`ascent-override:92.4%;descent-override:19%;line-gap-override:0%;${range}` +
	`src:url(${pretendard}) format("woff2-variations")}`;

export function installFonts(): void {
	const style = document.createElement("style");
	style.textContent = [
		face("Monti Pretendard"),
		face("Monti Pretendard Hangul", "unicode-range:U+AC00-D7AF, U+1100-11FF, U+3130-318F;"),
	].join("\n");
	document.head.append(style);
}
