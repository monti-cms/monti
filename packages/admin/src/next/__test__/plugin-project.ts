import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** 폴더 `dir` 아래에 파일들을 쓴다. 이름은 `/`로 나눈 상대 경로다. */
export function writeFiles(dir: string, files: Record<string, string>) {
	for (const [name, text] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
		writeFileSync(path.join(dir, name), text);
	}
}

/** 새 빈 프로젝트 폴더. */
export function makeProject(): string {
	return realpathSync(mkdtempSync(path.join(tmpdir(), "monti-admin-")));
}

/** `plugins`에 이 이름들을 차례로 등록한 `monti.config.ts`의 글. */
export function configText(names: readonly string[]): string {
	const plugins: { name: string }[] = names.map((name) => ({ name }));
	return `const plugins: { name: string }[] = ${JSON.stringify(plugins)};\nexport default { name: "시험 사이트", plugins };\n`;
}

/** `exports`를 가진 플러그인 패키지를 설치한다. 화면(`admin.js`)의 default export는 `{ name: <패키지 이름> }`이다. */
export function installPlugin(project: string, name: string, exports: Record<string, unknown>) {
	writeFiles(path.join(project, "node_modules", name), {
		"package.json": JSON.stringify({ name, type: "module", exports }),
		"index.js": "export default {};\n",
		"admin.js": `export default { name: ${JSON.stringify(name)} };\n`,
		"admin.css": `/* ${name} */\n`,
	});
}

/** 파일의 글. 없으면 빈 글이다. */
export function textOf(file: string): string {
	try {
		return readFileSync(file, "utf8");
	} catch {
		return "";
	}
}

/** 생성된 두 파일이 가져오는 것을 적힌 순서대로. 타입만 가져오는 줄은 뺀다. */
export function importsOf(outDir: string): { js: string[]; css: string[] } {
	const js = textOf(path.join(outDir, "admin-plugins.ts")).matchAll(/^import (?!type\b)\w+ from "([^"]*)";$/gm);
	const css = textOf(path.join(outDir, "admin.css")).matchAll(/^@import "([^"]*)";$/gm);
	return { js: [...js].map(([, name]) => name), css: [...css].map(([, name]) => name) };
}
