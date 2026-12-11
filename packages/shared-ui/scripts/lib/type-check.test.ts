import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkTypeUsage, type TypeUsageConfig } from "./type-check.ts";

const real = JSON.parse(
	readFileSync(join(import.meta.dirname, "../../tokens/type-usage.json"), "utf8"),
) as TypeUsageConfig;

const dirs: string[] = [];
afterEach(() => {
	for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** `pkg/`(패키지)와 그 옆 `admin/`을 가진 임시 작업 공간. 패키지 폴더를 돌려준다. */
function workspace(files: Record<string, string>): string {
	const dir = mkdtempSync(join(tmpdir(), "shared-ui-type-"));
	dirs.push(dir);
	for (const [name, content] of Object.entries(files)) {
		mkdirSync(dirname(join(dir, name)), { recursive: true });
		writeFileSync(join(dir, name), content);
	}
	mkdirSync(join(dir, "pkg"), { recursive: true });
	return join(dir, "pkg");
}

const check = (files: Record<string, string>) => checkTypeUsage(workspace(files), real);

describe("글자 사용 검사: 화면", () => {
	it("화면이 눈금 변수를 쓰면 막는다", () => {
		const found = check({ "pkg/src/screens/a.css": ".a {\n\tfont-size: var(--monti-font-size-14);\n}\n" });
		expect(found).toHaveLength(1);
		expect(found[0]).toMatchObject({ file: "src/screens/a.css", line: 2 });
		expect(found[0]?.message).toContain("--monti-font-size-14");
	});

	it("화면이 역할 변수와 이름 붙은 변형을 쓰면 통과한다", () => {
		const css = [
			".a {",
			"\tfont-size: var(--monti-text-body-size);",
			"\tline-height: var(--monti-text-multiline-line);",
			"\tfont-family: var(--monti-text-mono-family);",
			"\tfont-weight: var(--monti-text-body-weight);",
			"}",
		].join("\n");
		expect(
			check({ "pkg/src/screens/a.css": css, "admin/src/app/b.tsx": '<p className="text-body font-mono" />' }),
		).toEqual([]);
	});

	it("화면의 text-[15px]는 막는다", () => {
		const found = check({ "pkg/src/screens/a.tsx": '<p className="text-[15px]" />' });
		expect(found.map((p) => p.message)).toEqual([expect.stringContaining("text-[15px]")]);
	});

	it("화면의 날 값 선언과 Tailwind 크기 이름은 막는다", () => {
		const found = check({
			"pkg/src/screens/a.css": "a { letter-spacing: 0.02em; }\n",
			"pkg/src/screens/b.tsx": '<p className="md:text-sm leading-[28px]" />',
		});
		expect(found).toHaveLength(3);
	});

	it("패키지 밖(../admin) 화면도 검사한다", () => {
		const found = check({ "admin/src/screens/x.tsx": '<p style={{ fontSize: "15px" }} />' });
		expect(found[0]).toMatchObject({ file: "../admin/src/screens/x.tsx", line: 1 });
	});
});

describe("글자 사용 검사: 부품", () => {
	it("부품이 눈금을 쓰면 통과한다", () => {
		const css = ".a { font-size: var(--monti-font-size-14); font-weight: var(--monti-font-weight-500); }\n";
		expect(check({ "pkg/src/button/a.css": css })).toEqual([]);
	});

	it("부품도 날 값은 막는다", () => {
		const found = check({
			"pkg/src/button/a.css": ".a { font-size: 15px; }\n",
			"pkg/src/button/b.tsx": '<p className="text-[15px] leading-[28px]" />',
		});
		expect(found).toHaveLength(2);
	});
});

describe("글자 사용 검사: 없앤 역할과 범위", () => {
	it("없앤 역할은 부품과 화면 어디서나 막는다", () => {
		const found = check({
			"pkg/src/button/a.tsx": '<p className="text-prose" />',
			"admin/src/screens/b.css": ".a { font: var(--monti-text-editor-code-size); }\n",
		});
		expect(found).toHaveLength(2);
		expect(found.every((p) => p.message.includes("없어진 글자 역할"))).toBe(true);
	});

	it("어느 쪽에도 안 맞는 파일은 본 체 않는다", () => {
		expect(check({ "pkg/other/a.css": "a { font-size: 15px; }\n", "pkg/src/a.test.ts": "'text-prose'" })).toEqual([]);
	});

	it("없는 디렉터리가 있어도 죽지 않는다", () => {
		expect(checkTypeUsage(workspace({}), real)).toEqual([]);
	});
});
