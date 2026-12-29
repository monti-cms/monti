import { type Doc, MontiError, type ValidateDocOptions } from "@monti-cms/core";
import type { ExportedCopy, ExportedEntry, TransferBundle, TransferSource } from "@monti-cms/transfer";
import type { z } from "zod";
import { withMontiError } from "../monti-error.ts";
import { readMarkdown } from "../read/read-markdown.ts";
import { assertSafeValue, isRecord } from "../values.ts";
import { assertEntryFiles } from "./paths.ts";
import { MANIFEST } from "./render-bundle.ts";
import {
	type EntryFileRef,
	type EntryFrontmatter,
	foldersSchema,
	frontmatterSchema,
	manifestSchema,
	mediaSchema,
	templatesSchema,
} from "./schema.ts";

export interface ReadLimits {
	metadata: number;
	entry: number;
}

interface EntryFile {
	meta: EntryFrontmatter;
	copy: ExportedCopy;
}

function reject(message: string): never {
	throw new MontiError("BAD_REQUEST", message);
}

async function readText(source: TransferSource, file: string, maxBytes: number): Promise<string> {
	const bytes = await source.read(file, { maxBytes });
	if (bytes === null) reject(`필수 파일이 없다: ${file}`);
	if (bytes.byteLength > maxBytes) reject(`${file}이 ${maxBytes}바이트보다 크다`);
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return reject(`UTF-8 파일이 아니다: ${file}`);
	}
}

/** 메타데이터 JSON을 읽는다. 오류에는 파일 이름만 적고 내용은 적지 않는다. */
async function readJson<T>(source: TransferSource, file: string, schema: z.ZodType<T>, limits: ReadLimits): Promise<T> {
	const text = await readText(source, file, limits.metadata);
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		reject(`올바른 JSON 파일이 아니다: ${file}`);
	}
	inFile(file, () => withMontiError(() => assertSafeValue(value)));
	if (isRecord(value) && value.incomplete === true) reject("내보내기가 끝나지 않은 번들이다");
	const parsed = schema.safeParse(value);
	return parsed.success ? parsed.data : reject(`${file}의 형식이 올바르지 않다`);
}

/** 어느 파일이 잘못됐는지 오류에 적는다. */
function inFile<T>(file: string, run: () => T): T {
	try {
		return run();
	} catch (error) {
		if (error instanceof MontiError) throw new MontiError(error.code, `${file}: ${error.message}`);
		throw error;
	}
}

function assertMatches(ref: EntryFileRef, meta: EntryFrontmatter): void {
	const isSame = (["entryId", "collection", "locale", "state"] as const).every((key) => ref[key] === meta[key]);
	if (!isSame) reject(`${ref.file}의 프런트매터가 ${MANIFEST}과 다르다`);
}

async function readEntryFile(
	source: TransferSource,
	ref: EntryFileRef,
	docOptions: ValidateDocOptions,
	limits: ReadLimits,
): Promise<EntryFile> {
	const text = await readText(source, ref.file, limits.entry);
	const { doc, frontmatter } = inFile(ref.file, () =>
		readMarkdown(text, { ...docOptions, mdx: true, maxBytes: limits.entry }),
	);
	const parsed = frontmatterSchema.safeParse(frontmatter);
	if (!parsed.success) return reject(`${ref.file}의 프런트매터가 올바르지 않다`);
	const { slug, fields, hasBody } = parsed.data;
	assertMatches(ref, parsed.data);
	if (!hasBody && doc.blocks.length > 0) reject(`${ref.file}에 hasBody가 false인데 본문이 있다`);
	return { meta: parsed.data, copy: { slug, fields, ...bodyOf(doc, hasBody) } };
}

const bodyOf = (doc: Doc, hasBody: boolean): Pick<ExportedCopy, "body"> => (hasBody ? { body: doc } : {});

/** 한 언어의 작업본과 발행본을 합친다. */
function assembleLocale(files: readonly EntryFile[]): ExportedEntry["locales"][string] {
	const draft = files.find(({ meta }) => meta.state === "draft");
	const copy = files.find(({ meta }) => meta.state === "published");
	if (!draft) return reject("발행본만 있고 작업본이 없는 글이 있다");
	const { publishedAt } = draft.meta;
	if (copy && (publishedAt === undefined || copy.meta.publishedAt !== publishedAt)) {
		reject("작업본과 발행본의 발행 시각이 다른 글이 있다");
	}
	if (copy?.copy.body && !draft.copy.body) reject("발행본에만 본문이 있는 글이 있다");
	if (publishedAt === undefined) return { draft: draft.copy };
	return { draft: draft.copy, published: { published_at: publishedAt, ...(copy ? { copy: copy.copy } : {}) } };
}

/** 글 하나의 파일들을 합친다. 원문 언어와 폴더는 모든 파일에서 같아야 한다. */
function assembleEntry(files: readonly [EntryFile, ...EntryFile[]]): ExportedEntry {
	const { entryId, collection, sourceLocale, folderId } = files[0].meta;
	if (files.some(({ meta }) => meta.sourceLocale !== sourceLocale || meta.folderId !== folderId)) {
		reject("파일마다 원문 언어나 폴더가 다른 글이 있다");
	}
	const byLocale = Map.groupBy(files, ({ meta }) => meta.locale);
	if (!byLocale.has(sourceLocale)) reject("원문 언어의 파일이 없는 글이 있다");
	const locales = Object.fromEntries([...byLocale].map(([locale, copies]) => [locale, assembleLocale(copies)]));
	return { id: entryId, collection, source_locale: sourceLocale, folder_id: folderId, locales };
}

function assembleEntries(files: readonly EntryFile[]): ExportedEntry[] {
	const byEntry = Map.groupBy(files, ({ meta }) => JSON.stringify([meta.collection, meta.entryId.toLowerCase()]));
	return [...byEntry.values()].flatMap(([first, ...rest]) => (first ? [assembleEntry([first, ...rest])] : []));
}

/** 저장소의 파일들을 번들로 읽는다. 매니페스트가 가리키지 않는 파일은 보지 않는다. */
export async function readBundle(
	source: TransferSource,
	docOptions: ValidateDocOptions,
	limits: ReadLimits,
): Promise<TransferBundle> {
	const { entryFiles, ...manifest } = await readJson(source, MANIFEST, manifestSchema, limits);
	assertEntryFiles(entryFiles);
	const folders = await readJson(source, "folders.json", foldersSchema, limits);
	const media = await readJson(source, "media.json", mediaSchema, limits);
	const templates = await readJson(source, "templates.json", templatesSchema, limits);
	const files: EntryFile[] = [];
	for (const ref of entryFiles) files.push(await readEntryFile(source, ref, docOptions, limits));
	const { version, exportedAt, site } = manifest;
	const schema = manifest.schema as TransferBundle["schema"];
	return { version, exportedAt, site, schema, folders, media, templates, entries: assembleEntries(files) };
}
