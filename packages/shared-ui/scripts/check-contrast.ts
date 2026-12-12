// 의미 토큰의 글자 대비와, 어두운 쪽 채움이 바탕보다 밝은지를 본다. 모자라면 목록을 찍고 1로 끝난다.
import { readFileSync } from "node:fs";
import { checks, type Resolved, ratio } from "./lib/contrast.ts";

const tokens = JSON.parse(readFileSync(new URL("../tokens/tokens.json", import.meta.url), "utf8")) as Resolved;

let failed = 0;
for (const check of checks(tokens)) {
	const got = ratio(check.fg, check.bg);
	if (got < check.min) {
		console.error(`대비 부족: ${check.name} ${got.toFixed(2)}:1 < ${check.min}:1 (${check.fg} on ${check.bg})`);
		failed += 1;
	}
}
if (failed > 0) process.exit(1);
