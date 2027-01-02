/** 글 사본의 스키마 세대와 변경 순서를 담는 JSON 문자열. 날짜와는 별개의 버전이다. */
export type EntryVersion = string;

export interface EntryVersionParts {
	epoch: bigint;
	revision: bigint;
}

/** PostgreSQL bigint의 양의 정규 10진수 범위. */
const MAX_COMPONENT = 9223372036854775807n;
export const ENTRY_VERSION_PATTERN = /^v1:([1-9][0-9]{0,18}):([1-9][0-9]{0,18})$/;

/** 유효하지 않은 입력은 null. Number 변환으로 큰 정수의 정밀도를 잃지 않는다. */
export function parseEntryVersion(value: unknown): EntryVersionParts | null {
	if (typeof value !== "string") return null;
	const matched = ENTRY_VERSION_PATTERN.exec(value);
	if (matched === null || matched[0] !== value) return null;
	const epoch = BigInt(matched[1]);
	const revision = BigInt(matched[2]);
	return epoch <= MAX_COMPONENT && revision <= MAX_COMPONENT ? { epoch, revision } : null;
}

export function isEntryVersion(value: unknown): value is EntryVersion {
	return parseEntryVersion(value) !== null;
}

/** PG bigint 문자열 또는 정수에서 공개 버전을 만든다. Number는 받지 않는다. */
export function makeEntryVersion(epoch: string | bigint, revision: string | bigint): EntryVersion {
	if (
		(typeof epoch !== "string" && typeof epoch !== "bigint") ||
		(typeof revision !== "string" && typeof revision !== "bigint")
	)
		throw new TypeError("Invalid entry version");
	const token = `v1:${epoch}:${revision}`;
	if (!isEntryVersion(token)) throw new TypeError("Invalid entry version");
	return token;
}

/** 세대부터, 같은 세대면 사본의 순서부터 비교한다. 잘못된 토큰에는 순서를 부여하지 않는다. */
export function compareEntryVersions(left: EntryVersion, right: EntryVersion): -1 | 0 | 1 {
	const a = parseEntryVersion(left);
	const b = parseEntryVersion(right);
	if (a === null || b === null) throw new TypeError("Invalid entry version");
	const [x, y] = a.epoch === b.epoch ? [a.revision, b.revision] : [a.epoch, b.epoch];
	return x < y ? -1 : x > y ? 1 : 0;
}

/** 잘못된 토큰이나 다른 세대는 같은 스키마에서의 저장으로 보지 않는다. */
export function sameSchemaEpoch(left: unknown, right: unknown): boolean {
	const a = parseEntryVersion(left);
	const b = parseEntryVersion(right);
	return a !== null && b !== null && a.epoch === b.epoch;
}
