// "화면은 글자 역할만 쓴다" 검사. 위반이 있으면 file:line과 이유를 적고 1로 끝낸다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkTypeUsage, type TypeUsageConfig } from "./lib/type-check.ts";

const root = join(import.meta.dirname, "..");
const config = JSON.parse(readFileSync(join(root, "tokens/type-usage.json"), "utf8")) as TypeUsageConfig;

const problems = checkTypeUsage(root, config);

for (const { file, line, message } of problems) console.error(`${file}:${line} ${message}`);
if (problems.length > 0) process.exit(1);
