import type { Block, Schema } from "@monti-cms/core";
import { exportTo, importFrom, memoryStore } from "@monti-cms/transfer";
import { expect, it, onTestFinished } from "vitest";
import { createTestSite, uploadAndCreateMedia } from "../../../transfer/src/__test__/env";
import { textsOf } from "../__test__/bundles.ts";
import { block, code, kept, meaningOf, paragraph } from "../__test__/docs.ts";
import { KEPT_HTML, type MdxSyntax, mdxFormat } from "../index.ts";

const schema: Schema = {
	locales: ["ko"],
	collections: { posts: { body: true, fields: { title: { type: "text" } } } },
};

/** 가로세로 1픽셀인 PNG. */
const PNG = Uint8Array.from(
	Buffer.from(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
		"base64",
	),
);

async function openSite() {
	const site = await createTestSite({ schema, blocks: [{ type: "callout", holds: "blocks" }] });
	onTestFinished(site.drop);
	return site;
}

const bodyOf = (attrs: Record<string, unknown>, mediaId: string): Block[] => [
	block("callout", { attrs, children: [paragraph("안쪽")] }),
	code("graph TD", "mermaid"),
	kept("<!-- raw comment -->", KEPT_HTML),
	block("image", { attrs: { mediaId, alt: "그림" } }),
];

/** 새 사이트의 글을 `syntax`로 내보내고 다른 새 사이트로 가져온다. */
async function roundTrip(syntax: MdxSyntax | undefined, attrs: Record<string, unknown>) {
	const [from, to] = await Promise.all([openSite(), openSite()]);
	const media = await uploadAndCreateMedia(from.monti, { filename: "dot.png", mime_type: "image/png", bytes: PNG });
	const entry = await from.monti.entries.create({
		collection: "posts",
		locale: "ko",
		fields: { title: "글" },
		body: { blocks: bodyOf(attrs, media.id) },
	});
	const store = memoryStore();
	const exported = await exportTo(from.monti, store, { format: syntax ? mdxFormat({ syntax }) : mdxFormat() });
	const imported = await importFrom(to.monti, store, { format: mdxFormat() });
	const newId = imported.idMap.media[media.id] ?? "";
	const newMedia = await to.monti.media.get({ id: newId });
	const id = imported.idMap.entries[entry.id];
	const restored = await to.monti.entries.get({ id, locale: "ko", draft: true });
	return {
		exported,
		mdx: (await textsOf(store))[`entries/posts/${entry.id}/draft/ko.mdx`],
		isNewMedia: newId !== "" && newId !== media.id,
		body: meaningOf(restored.body?.blocks),
		expected: meaningOf(bodyOf(attrs, newId)),
		bytes: to.storageServer?.objects.get(newMedia.key)?.bytes,
	};
}

it('MDX-FMT-2 `@monti-cms/transfer`의 `exportTo`와 `importFrom`에 `format: mdxFormat()`을 넘겨 미디어 바이너리와 커스텀 블록이 든 사이트를 기본 JSX와 선택 `syntax: "directive"` 양쪽으로 왕복한다', async () => {
	const [jsx, directive] = await Promise.all([
		roundTrip(undefined, { tone: "warning", count: 2 }),
		roundTrip("directive", { tone: "warning" }),
	]);
	const exported = { format: "mdx", counts: { folders: 0, media: 1, templates: 0, entries: 1 } };
	// MDX-FMT-2.1
	expect([jsx.exported, directive.exported]).toEqual([exported, exported]);
	// MDX-FMT-2.1
	expect(jsx.mdx).toContain('<Callout count={2} tone="warning">');
	// MDX-FMT-2.1
	expect(directive.mdx).toContain(':::callout{tone="warning"}');
	const fence = "\n```mermaid\ngraph TD\n```\n";
	// MDX-FMT-2.1
	expect([jsx.mdx?.includes(fence), directive.mdx?.includes(fence)]).toEqual([true, true]);
	// MDX-FMT-2.2
	expect([jsx.body, directive.body]).toEqual([jsx.expected, directive.expected]);
	// MDX-FMT-2.2
	expect([jsx.isNewMedia, directive.isNewMedia]).toEqual([true, true]);
	// MDX-FMT-2.3
	expect([jsx.bytes, directive.bytes]).toEqual([PNG, PNG]);
});
