import type { EntryVersion } from "../../entry-version";
import type { Doc } from "../../rich-text/types";

/** 글 한 언어·상태의 필드 값과 본문: 키별 필드 값과 리치 텍스트 본문. 본문이 없으면 `body` 키가 없다. */
export interface EntryData {
	fields: Record<string, unknown>;
	body?: Doc;
}

/**
 * 글 한 언어의 발행 상태: 발행본이 없으면 `"draft"`, 발행본이 있고 작업본이 그 뒤에 고쳐졌으면 `"changed"`, 아니면
 * `"published"`.
 */
export type PublicationState = "draft" | "published" | "changed";

/**
 * 글 액션이 돌려주는 한 언어의 글: 작업본과 발행본이 같은 모양이다. 필드 값과 본문은 껍데기 없이 펼친다. `created_at`과
 * `updated_at`은 읽은 행의 시각이고, `published_updated_at`은 같은 언어의 발행본 수정 시각이다(미발행이면 null).
 * `version`은 읽은 사본, `published_version`은 같은 언어 발행 사본(없으면 null)의 버전이다.
 * `locales`는 그 글의 언어별 발행 상태다.
 */
export interface Entry extends EntryData {
	id: string;
	collection: string;
	locale: string;
	source_locale: string;
	folder_id: string | null;
	slug: string | null;
	published_at: Date | null;
	published_updated_at: Date | null;
	version: EntryVersion;
	published_version: EntryVersion | null;
	created_at: Date;
	updated_at: Date;
	locales: Record<string, PublicationState>;
}

/** `<collection>_data`의 `status`: 작업본 또는 발행본. */
export type Status = "draft" | "published";

/** `<collection>_data` 한 행의 키. */
export interface CopyKey {
	entry_id: string;
	locale: string;
	status: Status;
}
