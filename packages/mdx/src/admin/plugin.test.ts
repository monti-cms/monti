import { readFileSync } from "node:fs";
import path from "node:path";
import type { AdminDiagnoseContext, AdminPluginContext } from "@monti-cms/admin";
import { parseSync } from "vite";
import { expect, it } from "vitest";
import { code, kept, nested, paragraph } from "../__test__/docs.ts";
import { KEPT, KEPT_HTML } from "../index.ts";
import mdxAdmin from "./index.ts";

type Schema = NonNullable<AdminPluginContext["collectionSchema"]>;

const fields: Schema["fields"] = { title: { type: "text" } };
const posts: Schema = { body: true, fields };
const tags: Schema = { body: false, fields };

/** `file`에서 런타임에 불러오는 모듈들. 타입만 불러오는 것은 뺀다. */
function runtimeImportsOf(file: string): string[] {
	const { module, errors } = parseSync(file, readFileSync(file, "utf8"));
	if (errors.length > 0) throw new Error(`${file}을 읽지 못했다`);
	const statics = module.staticImports
		.filter(({ entries }) => entries.length === 0 || entries.some(({ isType }) => !isType))
		.map(({ moduleRequest }) => moduleRequest.value);
	const exports = module.staticExports
		.flatMap(({ entries }) => entries)
		.flatMap(({ isType, moduleRequest }) => (moduleRequest && !isType ? [moduleRequest.value] : []));
	const dynamics = module.dynamicImports.map(() => "import()");
	return [...statics, ...exports, ...dynamics];
}

/** `entry`에서 닿는 이 패키지의 모든 파일과, 그 파일들이 불러오는 바깥 모듈. */
function runtimeGraphOf(entry: string): { files: string[]; packages: string[] } {
	const files = new Set([entry]);
	const packages = new Set<string>();
	for (const file of files) {
		for (const name of runtimeImportsOf(file)) {
			if (name.startsWith(".")) files.add(path.resolve(path.dirname(file), name));
			else packages.add(name);
		}
	}
	return { files: [...files].map((file) => path.basename(file)), packages: [...packages] };
}

it('MDX-ADM-1 `createMdxAdminPlugin`은 `name: "mdx"` 플러그인을 반환하고 본문이 있는 컬렉션의 편집 화면에서만 MDX 보기를 표시하며 코어 런타임에 의존하지 않는다', () => {
	const when = mdxAdmin.editorViews?.[0]?.when;
	const { files, packages } = runtimeGraphOf(path.join(import.meta.dirname, "index.ts"));
	// MDX-ADM-1.1
	expect(mdxAdmin).toMatchObject({
		name: "mdx",
		editorViews: [{ id: "source", label: "MDX", menuLabel: "MDX로 보기", placement: "topbar" }],
		diagnoseEntry: expect.any(Function),
	});
	// MDX-ADM-1.2
	expect([
		when?.({ screen: "editor", collection: "posts", collectionSchema: posts }),
		when?.({ screen: "list", collection: "posts", collectionSchema: posts }),
		when?.({ screen: "editor", collection: "tags", collectionSchema: tags }),
	]).toEqual([true, false, false]);
	// MDX-ADM-1.3
	expect(files).toEqual(expect.arrayContaining(["plugin.tsx", "mdx-view.tsx", "write-mdx.ts", "kept.ts"]));
	// MDX-ADM-1.3
	expect(packages.filter((name) => name.startsWith("@monti-cms/")).sort()).toEqual([
		"@monti-cms/admin",
		"@monti-cms/ui",
	]);
});

const diagnose = (body: AdminDiagnoseContext["body"]) =>
	mdxAdmin.diagnoseEntry?.({
		collection: "posts",
		collectionSchema: posts,
		entryId: "e1",
		locale: "ko",
		sourceLocale: "ko",
		slug: null,
		fields: {},
		body,
	});

it("MDX-ADM-2 `diagnoseEntry`는 본문에 남아 있는 `kept: true` 미변환 MDX·HTML 블록마다 고유 ID와 해당 블록 대상을 가진 경고 진단을 반환한다", async () => {
	const ordinary = [paragraph("글"), code("<Tweet />", KEPT), code("<div>raw</div>", KEPT_HTML)];
	const found = await diagnose({
		blocks: [...ordinary, kept('<Tweet id="1" />', KEPT, "b-1"), kept("<div>raw</div>", KEPT_HTML, "b-2")],
	});
	const [first, second] = found ?? [];
	// MDX-ADM-2.1
	expect(found).toMatchObject([
		{ tone: "warning", target: { kind: "block", id: "b-1" } },
		{ tone: "warning", target: { kind: "block", id: "b-2" } },
	]);
	// MDX-ADM-2.2
	expect([Boolean(first?.id), Boolean(second?.id), first?.id === second?.id]).toEqual([true, true, false]);
	// MDX-ADM-2.2
	expect(first?.label).toContain("Tweet");
	// MDX-ADM-2.3
	expect(await diagnose({ blocks: ordinary })).toEqual([]);
});

it("MDX-ADM-3 `diagnoseEntry`는 본문이 없거나 비정상 블록 구조·32단계 초과 중첩에서도 예외 없이 빈 배열을 반환한다", async () => {
	const malformed = JSON.parse('{ "blocks": "글" }');
	// MDX-ADM-3.1
	expect([await diagnose(undefined), await diagnose(malformed), await diagnose(nested(40))]).toEqual([[], [], []]);
});
