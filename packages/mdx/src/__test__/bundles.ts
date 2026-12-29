import { randomUUID } from "node:crypto";
import type { Block, Schema } from "@monti-cms/core";
import type { ExportedCopy, ExportedEntry, TransferBundle, TransferFormat, TransferSource } from "@monti-cms/transfer";
import { memoryStore } from "@monti-cms/transfer";
import { mdxFormat } from "../format/mdx-format.ts";
import { meaningOf } from "./docs.ts";
import { codeOf } from "./errors.ts";

// 전송 형식 시험에서 번들과 저장소를 만드는 도구.

export const schema: Schema = {
	locales: ["ko", "en", "ja"],
	collections: {
		posts: { body: true, fields: { title: { type: "text" } } },
		tags: { fields: { title: { type: "text" } } },
	},
};

export const PUBLISHED_AT = "2026-12-10T01:00:00.000Z";

export const copyOf = (title: unknown, ...blocks: Block[]): ExportedCopy => ({
	slug: null,
	fields: { title },
	body: { blocks },
});

/** `ko`가 원문인 글. */
export const entryOf = (locales: ExportedEntry["locales"], rest: Partial<ExportedEntry> = {}): ExportedEntry => ({
	id: randomUUID(),
	collection: "posts",
	source_locale: "ko",
	folder_id: null,
	locales,
	...rest,
});

export const bundleOf = (...entries: ExportedEntry[]): TransferBundle => ({
	version: 1,
	folders: [],
	media: [],
	templates: [],
	entries,
});

/** 본문의 블록 `id`를 뺀 글. 읽을 때마다 새로 붙는다. */
export function entryMeaning({ locales, ...entry }: ExportedEntry): object {
	const copyMeaning = ({ body, ...copy }: ExportedCopy) => ({ ...copy, body: body && meaningOf(body.blocks) });
	const byLocale = Object.entries(locales).map(([locale, { draft, published }]) => [
		locale,
		{
			draft: copyMeaning(draft),
			published: published && {
				at: published.published_at,
				copy: published.copy && copyMeaning(published.copy),
			},
		},
	]);
	return { ...entry, locales: Object.fromEntries(byLocale) };
}

export const readWith = (source: TransferSource, format: TransferFormat = mdxFormat()): Promise<TransferBundle> =>
	format.read(source, { schema, docOptions: {} });

/** 저장소의 모든 파일을 글로 읽은 것. */
export async function textsOf(source: TransferSource): Promise<Record<string, string>> {
	const files = await source.list();
	const read = async (file: string) => [file, new TextDecoder().decode((await source.read(file)) ?? undefined)];
	return Object.fromEntries(await Promise.all(files.map(read)));
}

/** 경로도 크기도 검사하지 않는 저장소. 형식이 스스로 거절하는지 본다. */
export const looseSource = (files: Record<string, string>): TransferSource => ({
	list: async () => Object.keys(files),
	read: async (file) => (files[file] === undefined ? null : new TextEncoder().encode(files[file])),
});

/** `bundle`을 MDX로 쓴 파일들. */
export async function filesOf(bundle: TransferBundle): Promise<Record<string, string>> {
	const store = memoryStore();
	await mdxFormat().write(bundle, store, { docOptions: {} });
	return textsOf(store);
}

/** 거절한 `MontiError`의 코드. 거절하지 않았거나 다른 오류면 그 사실을 적은 글이다. */
export function rejectionOf(run: Promise<unknown>): Promise<string> {
	return run.then(() => "거절하지 않음", codeOf);
}
