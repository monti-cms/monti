import { MontiError } from "@monti-cms/core";
import { z } from "zod";
import { assertSafeJsonValue, compareText, parseBundle } from "../schema";
import { DEFAULT_JSON_MAX_BYTES, encodeCollectionFile, normalizePath } from "../store/path";
import type { ExportedEntry, TransferBundle, TransferFormat, TransferSource, TransferTarget } from "../types";

const decoder = new TextDecoder("utf-8", { fatal: true });

const entryFileRefSchema = z.object({
	collection: z.string().min(1),
	file: z.string().min(1),
});

const manifestSchema = z.object({
	version: z.literal(1),
	format: z.literal("json"),
	exportedAt: z.iso.datetime({ offset: true }).optional(),
	site: z.object({ name: z.string().min(1) }).optional(),
	schema: z.object({ locales: z.array(z.string()), collections: z.record(z.string(), z.unknown()) }).optional(),
	entryFiles: z.array(entryFileRefSchema),
});

function toJson(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`;
}

/** `entries`를 컬렉션별로 묶고 컬렉션·`id` 사전순으로 정렬해 기록한 뒤 `entryFiles` 목록을 돌려준다. */
async function writeEntryFiles(entries: ExportedEntry[], target: TransferTarget) {
	const grouped = new Map<string, ExportedEntry[]>();
	for (const entry of entries) {
		const list = grouped.get(entry.collection) ?? [];
		list.push(entry);
		grouped.set(entry.collection, list);
	}
	const entryFiles: Array<{ collection: string; file: string }> = [];
	for (const collection of [...grouped.keys()].sort(compareText)) {
		const file = encodeCollectionFile(collection);
		const sorted = [...(grouped.get(collection) ?? [])].sort((a, b) => compareText(a.id, b.id));
		await target.write(file, toJson(sorted));
		entryFiles.push({ collection, file });
	}
	return entryFiles;
}

async function readRequiredJson(source: TransferSource, file: string): Promise<unknown> {
	const bytes = await source.read(file, { maxBytes: DEFAULT_JSON_MAX_BYTES });
	if (bytes === null) throw new MontiError("BAD_REQUEST", `필수 파일이 없다: ${file}`);
	let parsed: unknown;
	try {
		parsed = JSON.parse(decoder.decode(bytes));
	} catch {
		throw new MontiError("BAD_REQUEST", `올바른 JSON 파일이 아니다: ${file}`);
	}
	assertSafeJsonValue(parsed);
	return parsed;
}

function validateEntryFileRefs(refs: Array<{ collection: string; file: string }>): void {
	const seenCollections = new Set<string>();
	const seenFiles = new Set<string>();
	for (const ref of refs) {
		const file = normalizePath(ref.file);
		if (!file.startsWith("entries/") || !file.endsWith(".json") || file.split("/").length !== 2) {
			throw new MontiError("BAD_REQUEST", `entryFiles 경로는 entries/<파일>.json이어야 한다: ${ref.file}`);
		}
		if (seenCollections.has(ref.collection) || seenFiles.has(file)) {
			throw new MontiError("BAD_REQUEST", `entryFiles에 중복된 컬렉션 또는 파일이 있다: ${ref.collection}`);
		}
		seenCollections.add(ref.collection);
		seenFiles.add(file);
	}
}

async function readEntries(
	source: TransferSource,
	refs: Array<{ collection: string; file: string }>,
): Promise<unknown[]> {
	validateEntryFileRefs(refs);
	const all: unknown[] = [];
	for (const ref of refs) {
		const raw = await readRequiredJson(source, ref.file);
		if (!Array.isArray(raw)) throw new MontiError("BAD_REQUEST", `글 파일은 배열이어야 한다: ${ref.file}`);
		for (const item of raw) {
			const collection =
				typeof item === "object" && item !== null ? (item as { collection?: unknown }).collection : undefined;
			if (collection !== ref.collection) {
				throw new MontiError("BAD_REQUEST", `${ref.file} 안의 글 컬렉션이 "${ref.collection}"과 다르다`);
			}
			all.push(item);
		}
	}
	return all;
}

async function writeJson(bundle: TransferBundle, target: TransferTarget): Promise<void> {
	const folders = [...bundle.folders].sort((a, b) => compareText(a.scope, b.scope) || compareText(a.id, b.id));
	const media = [...bundle.media].sort((a, b) => compareText(a.id, b.id));
	const templates = [...bundle.templates].sort(
		(a, b) => compareText(a.collection, b.collection) || compareText(a.id, b.id),
	);
	// 덮어쓰기 도중 실패해도 기존 manifest.json이 새 파일과 옛 파일을 섞어 읽지 못하게 먼저 미완료 표시를 기록한다.
	await target.write("manifest.json", toJson({ version: 1, format: "json", incomplete: true }));
	await target.write("folders.json", toJson(folders));
	await target.write("media.json", toJson(media));
	await target.write("templates.json", toJson(templates));
	const entryFiles = await writeEntryFiles(bundle.entries, target);
	const manifest = {
		version: 1 as const,
		format: "json" as const,
		...(bundle.exportedAt !== undefined ? { exportedAt: bundle.exportedAt } : {}),
		...(bundle.site !== undefined ? { site: bundle.site } : {}),
		...(bundle.schema !== undefined ? { schema: bundle.schema } : {}),
		entryFiles,
	};
	// manifest.json을 가장 마지막에 기록해 부분 기록된 번들이 유효한 매니페스트로 보이지 않게 한다.
	await target.write("manifest.json", toJson(manifest));
}

async function readJson(source: TransferSource): Promise<TransferBundle> {
	const rawManifest = await readRequiredJson(source, "manifest.json");
	const manifest = manifestSchema.safeParse(rawManifest);
	if (!manifest.success) {
		throw new MontiError("BAD_REQUEST", "manifest.json 형식이 올바르지 않다", manifest.error.issues);
	}
	const folders = await readRequiredJson(source, "folders.json");
	const media = await readRequiredJson(source, "media.json");
	const templates = await readRequiredJson(source, "templates.json");
	const entries = await readEntries(source, manifest.data.entryFiles);
	const { version, exportedAt, site, schema } = manifest.data;
	return parseBundle({ version, exportedAt, site, schema, folders, media, templates, entries });
}

/** 기본 내장 콘텐츠 무손실 JSON 형식(`manifest.json` + `folders.json` + `media.json` + `templates.json` + `entries/*.json`). */
export const jsonFormat: TransferFormat = {
	name: "json",
	write: writeJson,
	read: readJson,
};
