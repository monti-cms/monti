import type { Entry } from "../resources/entries/types";

/** 실제로 읽었거나 저장한 작업본의 검토 버전을 그대로 발행·취소 요청에 옮긴다. */
export function reviewedPublication(entry: Entry) {
	return {
		id: entry.id,
		locale: entry.locale,
		expected_version: entry.version,
		expected_published_version: entry.published_version,
	};
}
