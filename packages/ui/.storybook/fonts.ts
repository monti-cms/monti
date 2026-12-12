import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// Storybook 전용 글꼴: 토큰의 글꼴 이름(`Monti Pretendard`, `Monti Plex Mono`, 한글은 `Monti Pretendard Hangul`)으로 @font-face를 만든다.
// Pretendard는 ascent·descent를 덮어써서 고정 높이 상자 안에서 글자가 반 px 안으로 가운데에 선다(여백으로 글자를 밀지 않는다).

const ASCENT_OVERRIDE = "92.4%";
const DESCENT_OVERRIDE = "19%";
const HANGUL = "U+AC00-D7AF, U+1100-11FF, U+3130-318F";

const require = createRequire(import.meta.url);
const pretendardDir = path.dirname(require.resolve("pretendard/package.json"));
const plexDir = path.dirname(require.resolve("@fontsource/ibm-plex-mono/package.json"));

/** `staticDirs`가 `./fonts/pretendard`, `./fonts/ibm-plex-mono`로 내보내는 폴더. */
export const fontDirs = {
	pretendard: path.join(pretendardDir, "dist", "web", "variable", "woff2"),
	plex: path.join(plexDir, "files"),
};

function pretendardFace(family: string, range?: string): string {
	const rangeRule = range ? `unicode-range:${range};` : "";
	return (
		`@font-face{font-family:"${family}";font-style:normal;font-weight:45 920;font-display:swap;` +
		`ascent-override:${ASCENT_OVERRIDE};descent-override:${DESCENT_OVERRIDE};line-gap-override:0%;${rangeRule}` +
		`src:url(./fonts/pretendard/PretendardVariable.woff2) format("woff2-variations")}`
	);
}

/** 미리보기와 관리자 틀의 `<head>`에 넣는 @font-face 규칙. */
export function fontFaces(): string {
	const latin = JSON.parse(readFileSync(path.join(plexDir, "unicode.json"), "utf8")).latin;
	const plex = [400, 500, 600].map(
		(weight) =>
			`@font-face{font-family:"Monti Plex Mono";font-style:normal;font-display:swap;font-weight:${weight};` +
			`src:url(./fonts/ibm-plex-mono/ibm-plex-mono-latin-${weight}-normal.woff2) format("woff2");unicode-range:${latin}}`,
	);
	return [pretendardFace("Monti Pretendard"), pretendardFace("Monti Pretendard Hangul", HANGUL), ...plex].join("\n");
}
