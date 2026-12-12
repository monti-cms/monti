import plex400 from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url";
import plex500 from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url";
import plex600 from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2?url";
import pretendard from "pretendard/dist/web/variable/woff2/PretendardVariable.woff2?url";

// 데모 앱의 글꼴(Storybook의 `.storybook/fonts.ts`와 같은 규칙): 토큰의 글꼴 이름으로 @font-face를 만든다.
// Pretendard는 ascent·descent를 덮어써서 고정 높이 상자 안에서 글자가 가운데에 선다. 사이트에 놓일 때는 사이트가 글꼴을 준다.

const HANGUL = "U+AC00-D7AF, U+1100-11FF, U+3130-318F";
const LATIN =
	"U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";

const pretendardFace = (family: string, range?: string) =>
	`@font-face{font-family:"${family}";font-style:normal;font-weight:45 920;font-display:swap;` +
	`ascent-override:92.4%;descent-override:19%;line-gap-override:0%;${range ? `unicode-range:${range};` : ""}` +
	`src:url(${pretendard}) format("woff2-variations")}`;

const plexFace = (weight: number, url: string) =>
	`@font-face{font-family:"Monti Plex Mono";font-style:normal;font-display:swap;font-weight:${weight};` +
	`src:url(${url}) format("woff2");unicode-range:${LATIN}}`;

/** 문서 머리에 @font-face를 한 번 넣는다. */
export function loadFonts(): void {
	const style = document.createElement("style");
	style.dataset.montiFonts = "";
	style.textContent = [
		pretendardFace("Monti Pretendard"),
		pretendardFace("Monti Pretendard Hangul", HANGUL),
		plexFace(400, plex400),
		plexFace(500, plex500),
		plexFace(600, plex600),
	].join("\n");
	document.head.append(style);
}
