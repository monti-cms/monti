import type { ExportedCopy, ExportedEntry, TransferBundle } from "@monti-cms/transfer";
import { toMdx } from "../to-mdx.ts";
import type { MdxSyntax } from "../types.ts";
import { entryFilePath } from "./paths.ts";
import type { EntryFileRef, EntryFrontmatter } from "./schema.ts";

export const MANIFEST = "manifest.json";

/** 저장소에 쓸 파일들. `manifest.json`은 다른 파일을 모두 쓴 뒤에 쓴다. */
export interface RenderedBundle {
	files: Map<string, string>;
	manifest: string;
}

/** 쓰기가 끝나기 전까지 매니페스트 자리에 두는 표시. 이것이 남은 저장소는 읽지 않는다. */
export const INCOMPLETE_MANIFEST = toJson({ version: 1, format: "mdx", incomplete: true });

function toJson(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`;
}

function renderCopy(
	copy: ExportedCopy,
	meta: Omit<EntryFrontmatter, "slug" | "hasBody" | "fields">,
	syntax: MdxSyntax,
) {
	const { slug, fields, body } = copy;
	return toMdx(body ?? null, { syntax, frontmatter: { ...meta, slug, hasBody: body !== undefined, fields } });
}

/** 글 하나의 언어마다 작업본 파일과, 작업본과 다를 때만 발행본 파일을 만든다. */
function renderEntry(entry: ExportedEntry, syntax: MdxSyntax, files: Map<string, string>): EntryFileRef[] {
	const refs: EntryFileRef[] = [];
	for (const [locale, { draft, published }] of Object.entries(entry.locales)) {
		const add = (state: EntryFileRef["state"], copy: ExportedCopy) => {
			const id = { entryId: entry.id, collection: entry.collection, locale, state };
			const publishedAt = published && { publishedAt: published.published_at };
			const meta = { ...id, sourceLocale: entry.source_locale, folderId: entry.folder_id, ...publishedAt };
			const file = entryFilePath(id);
			files.set(file, renderCopy(copy, meta, syntax));
			refs.push({ ...id, file });
		};
		add("draft", draft);
		if (published?.copy) add("published", published.copy);
	}
	return refs;
}

/** 번들을 파일들로 바꾼다. 저장소에는 아직 아무것도 쓰지 않는다. */
export function renderBundle(bundle: TransferBundle, syntax: MdxSyntax): RenderedBundle {
	const { exportedAt, site, schema, folders, media, templates, entries } = bundle;
	const files = new Map([
		["folders.json", toJson(folders)],
		["media.json", toJson(media)],
		["templates.json", toJson(templates)],
	]);
	const entryFiles = entries.flatMap((entry) => renderEntry(entry, syntax, files));
	return { files, manifest: toJson({ version: 1, format: "mdx", exportedAt, site, schema, entryFiles }) };
}
