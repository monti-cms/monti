// tokens.json -> 만들어질 파일 내용. 파일을 쓰고 비교하는 일은 scripts/build-tokens.ts가 한다.

import { renderCss } from "./render-css.ts";
import { renderTs } from "./render-ts.ts";
import { aiFlagProblems, parseTokens, type TokenSet } from "./tokens.ts";

export interface Outputs {
	"styles/tokens.css": string;
	"src/tokens.generated.ts": string;
}

/** 소스 텍스트에서 `"name": {` 가 있는 줄 번호. */
export function lineOfKey(source: string, name: string): number {
	const index = source.indexOf(`"${name}": {`);
	return index === -1 ? 1 : source.slice(0, index).split("\n").length;
}

/** json 텍스트를 읽어 검증하고(AI 표시 포함) 출력 파일 내용을 만든다. 같은 입력은 같은 출력. */
export function buildOutputs(source: string, file = "tokens/tokens.json"): { set: TokenSet; outputs: Outputs } {
	const set = parseTokens(JSON.parse(source));
	const problems = aiFlagProblems(set, file, (name) => lineOfKey(source, name));
	if (problems.length > 0) {
		throw new Error(problems.map((p) => `${p.file}:${p.line} ${p.message}`).join("\n"));
	}
	return { set, outputs: { "styles/tokens.css": renderCss(set), "src/tokens.generated.ts": renderTs(set) } };
}
