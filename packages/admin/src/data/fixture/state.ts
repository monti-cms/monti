import type { Doc } from "@monti-cms/core";
import type { ApiKey, Folder, MediaDetail, Schema, Template } from "../types.ts";

/** 글 한 언어의 작업본이나 발행본 한 벌. */
export interface Copy {
	slug: string | null;
	fields: Record<string, unknown>;
	body?: Doc;
	created_at: Date;
	updated_at: Date;
}

/** 글 한 언어: 작업본은 늘 있고, 발행본은 발행했을 때만 있다. `published_at`은 발행본의 것이다. */
export interface LocaleCopies {
	draft: Copy;
	published?: Copy;
	published_at: Date | null;
}

/** 휴지통에 간 것: 언제, 그리고 폴더와 함께 갔으면 그 폴더(목록에는 폴더만 보인다). */
interface Trashed {
	trashed_at: Date | null;
	trashed_with?: string;
}

export interface EntryRow extends Trashed {
	id: string;
	collection: string;
	source_locale: string;
	folder_id: string | null;
	locales: Map<string, LocaleCopies>;
}

export interface FolderRow extends Folder, Trashed {}

export interface MediaRow extends Omit<MediaDetail, "uses">, Trashed {
	uses: MediaDetail["uses"];
}

export interface KeyRow extends ApiKey {
	/** fixture에서만: 확인(`keys.check`)이 거절할 키. */
	rejects?: boolean;
}

/** 번역 언어 하나에서 확인해 둔 원문: 필드 값과 블록. */
export interface Seen {
	fields: Record<string, unknown>;
	blocks: Record<string, { value?: unknown; link?: string; exclude?: true }>;
}

/** fixture 한 벌의 메모리 상태. 쓰기는 이것을 실제로 바꾼다. */
export interface FixtureState {
	schema: Schema;
	config: { name: string; dev: boolean };
	entries: Map<string, EntryRow>;
	folders: Map<string, FolderRow>;
	media: Map<string, MediaRow>;
	keys: Map<string, KeyRow>;
	templates: Map<string, Template>;
	/** `${entryId}:${locale}` → 확인해 둔 원문. */
	seen: Map<string, Seen>;
	admin: { id: string; email: string; password: string } | null;
	signedIn: boolean;
	/** 발급한 업로드 키 → 올린 파일의 정보(`startUpload`가 받은 것). */
	uploads: Map<string, { mime_type: string; size: number }>;
}
