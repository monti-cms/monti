// tokens/tokens.json -> styles/tokens.css, src/tokens.generated.ts
// `--check`: 아무것도 쓰지 않고, 커밋된 파일이 새로 만든 것과 다르면 1로 끝낸다.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildOutputs } from "./lib/build.ts";

const root = join(import.meta.dirname, "..");
const check = process.argv.includes("--check");

const { outputs } = buildOutputs(readFileSync(join(root, "tokens/tokens.json"), "utf8"));

const stale: string[] = [];
for (const [file, content] of Object.entries(outputs)) {
	const path = join(root, file);
	if (!check) writeFileSync(path, content);
	else if (!existsSync(path) || readFileSync(path, "utf8") !== content) stale.push(file);
}

if (stale.length > 0) {
	console.error(
		`토큰 산출물이 tokens.json과 다릅니다: ${stale.join(", ")}\n\`pnpm --filter @monti-cms/shared-ui tokens:build\`를 실행하세요.`,
	);
	process.exit(1);
}
