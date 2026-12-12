// 토큰 원본(tokens/*.json)에서 styles/*.css와 tokens/tokens.json을 만든다. `--check`는 파일을 쓰지 않고 오래됐는지만 본다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
	flatten,
	HEADER,
	renderBase,
	renderSemantic,
	renderTailwindTheme,
	resolveAll,
	type Semantic,
	type Tree,
} from "./lib/tokens.ts";

const root = new URL("../", import.meta.url);
const read = (file: string) => JSON.parse(readFileSync(new URL(file, root), "utf8")) as Tree;

const base = flatten(read("tokens/base.json"));
const outputs: [string, string][] = [["styles/base.css", renderBase(base)]];
const imports = ["base.css"];

if (existsSync(new URL("tokens/semantic.json", root))) {
	const semantic = read("tokens/semantic.json") as unknown as Semantic;
	outputs.push(["styles/semantic.css", renderSemantic(semantic, base)]);
	outputs.push(["styles/theme.css", renderTailwindTheme(semantic, base)]);
	outputs.push(["tokens/tokens.json", `${JSON.stringify(resolveAll(semantic, base), null, "\t")}\n`]);
	imports.push("semantic.css");
}
outputs.push(["styles/tokens.css", HEADER("tokens/*.json") + imports.map((file) => `@import "./${file}";\n`).join("")]);

const check = process.argv.includes("--check");
let stale = 0;
for (const [file, text] of outputs) {
	const url = new URL(file, root);
	if (check) {
		if (!existsSync(url) || readFileSync(url, "utf8") !== text) {
			console.error(`오래됨: ${file} (tokens:build를 돌린다)`);
			stale += 1;
		}
	} else writeFileSync(url, text);
}
if (stale > 0) process.exit(1);
