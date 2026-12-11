// "파랑은 AI 전용" 검사. 위반이 있으면 file:line과 이유를 적고 1로 끝낸다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type AiUsageConfig, checkTokenLayer, checkUsageLayer } from "./lib/ai-check.ts";
import { lineOfKey } from "./lib/build.ts";
import { parseTokens } from "./lib/tokens.ts";

const root = join(import.meta.dirname, "..");
const source = readFileSync(join(root, "tokens/tokens.json"), "utf8");
const config = JSON.parse(readFileSync(join(root, "tokens/ai-usage.json"), "utf8")) as AiUsageConfig;

const set = parseTokens(JSON.parse(source));
const aiNames = set.color.filter((token) => token.ai).map((token) => token.name);

const problems = [
	...checkTokenLayer(set, "tokens/tokens.json", (name) => lineOfKey(source, name)),
	...checkUsageLayer(root, config, aiNames),
];

for (const { file, line, message } of problems) console.error(`${file}:${line} ${message}`);
if (problems.length > 0) process.exit(1);
