import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { prepareAdminPlugins } from "@monti-cms/admin/next/prepare";
import { afterEach, beforeEach, expect, it } from "vitest";
import { seo } from "./index.ts";

const CONFIG = `import { seo } from "@monti-cms/seo";
export default { name: "시험 사이트", plugins: [seo()] };
`;

let project: string;

/** 이 패키지를 설치하고 `seo()`를 등록한 새 프로젝트. */
beforeEach(() => {
	project = mkdtempSync(path.join(tmpdir(), "monti-seo-"));
	mkdirSync(path.join(project, "node_modules/@monti-cms"), { recursive: true });
	symlinkSync(path.resolve(import.meta.dirname, ".."), path.join(project, "node_modules/@monti-cms/seo"), "junction");
	writeFileSync(path.join(project, "monti.config.ts"), CONFIG);
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

it('SEO-8 `seo()`는 `name: "@monti-cms/seo"` 마커 플러그인을 반환하고 `prepareAdminPlugins`가 실제 패키지의 `./admin`과 `./admin.css`를 자동 연결한다', async () => {
	const plugin = seo();
	const { outDir } = await prepareAdminPlugins({ cwd: project });
	const textOf = (file: string) => readFileSync(path.join(outDir, file), "utf8");
	// SEO-8.1
	expect(plugin).toEqual({ name: "@monti-cms/seo" });
	// SEO-8.2
	expect(textOf("admin-plugins.ts")).toContain('from "@monti-cms/seo/admin"');
	// SEO-8.2
	expect(textOf("admin.css")).toContain('@import "@monti-cms/seo/admin.css"');
});
