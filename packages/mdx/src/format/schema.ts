import type { Doc } from "@monti-cms/core";
import { z } from "zod";
import { MAX_INTEGER } from "../constants.ts";
import { isRecord } from "../values.ts";

const uuid = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const state = z.enum(["draft", "published"]);
const dimension = z.number().int().min(1).max(MAX_INTEGER).nullable();

const entryFileRef = z.object({
	collection: z.string().min(1),
	entryId: uuid,
	locale: z.string().min(1),
	state,
	file: z.string(),
});

/** 매니페스트가 가리키는 글 파일 하나. */
export type EntryFileRef = z.infer<typeof entryFileRef>;

export const manifestSchema = z.object({
	version: z.literal(1),
	format: z.literal("mdx"),
	exportedAt: timestamp.optional(),
	site: z.object({ name: z.string().min(1) }).optional(),
	schema: z.object({ locales: z.array(z.string()), collections: z.record(z.string(), z.unknown()) }).optional(),
	entryFiles: z.array(entryFileRef),
});

export const foldersSchema = z.array(
	z.object({ id: uuid, scope: z.string().min(1), name: z.string().min(1), parent_id: uuid.nullable() }),
);

export const mediaSchema = z.array(
	z.object({
		id: uuid,
		folder_id: uuid.nullable(),
		filename: z.string().min(1),
		mime_type: z.string().min(1),
		size: z.number().int().min(0).max(MAX_INTEGER).optional(),
		width: dimension,
		height: dimension,
		url: z.string().optional(),
		file: z.string().optional(),
	}),
);

export const templatesSchema = z.array(
	z.object({
		id: uuid,
		collection: z.string().min(1),
		name: z.string().min(1),
		content: z.custom<Doc>(isRecord),
	}),
);

export const frontmatterSchema = z.object({
	entryId: uuid,
	collection: z.string().min(1),
	locale: z.string().min(1),
	state,
	sourceLocale: z.string().min(1),
	folderId: uuid.nullable(),
	slug: z.string().nullable(),
	publishedAt: timestamp.optional(),
	hasBody: z.boolean(),
	fields: z.record(z.string(), z.unknown()),
});

/** 글 파일 하나의 프런트매터. */
export type EntryFrontmatter = z.infer<typeof frontmatterSchema>;
