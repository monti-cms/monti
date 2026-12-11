import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
/** AI 톤은 있는 부품 클래스의 색을 일부러 덮어쓴다(`tokens/ai-usage.json`이 파랑을 이 파일에만 허락한다). */
const OVERRIDES = new Set(["primitives/ai-tone.css"]);

function cssFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return cssFiles(path);
		return entry.name.endsWith(".css") ? [path] : [];
	});
}

/**
 * 규칙의 선택자 가운데 조상 없이 `.mt-` 클래스로 시작하고, 첫 덩어리에 그 클래스만 있는 것(속성, 의사 클래스는 된다)의 클래스 이름들.
 * `.mt-menu.mt-pick`처럼 두 클래스가 겹친 갈래는 다른 부품이 맡은 변형이라 세지 않는다.
 */
function leadingClasses(css: string): Set<string> {
	const classes = new Set<string>();
	const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
	for (const match of source.matchAll(/([^{};]+)\{/g)) {
		const prelude = (match[1] ?? "").trim();
		if (prelude.startsWith("@")) continue;
		for (const selector of prelude.split(",")) {
			const compound = selector.trim().split(/[\s>+~]/)[0] ?? "";
			const lead = /^\.(mt-[\w-]+)/.exec(compound);
			if (lead?.[1] && compound.split(".").length === 2) classes.add(lead[1]);
		}
	}
	return classes;
}

describe("스타일시트의 클래스 주인", () => {
	it("조상 없이 시작하는 `.mt-` 클래스 규칙은 한 파일에만 있다(ai-tone.css만 덮어쓴다)", () => {
		const owners = new Map<string, string[]>();
		for (const file of cssFiles(SRC)) {
			const name = relative(SRC, file).replaceAll("\\", "/");
			if (OVERRIDES.has(name)) continue;
			for (const cls of leadingClasses(readFileSync(file, "utf8"))) {
				owners.set(cls, [...(owners.get(cls) ?? []), name]);
			}
		}
		const shared = [...owners]
			.filter(([, files]) => files.length > 1)
			.map(([cls, files]) => `.${cls}: ${files.join(", ")}`);
		expect(shared).toEqual([]);
	});
});
