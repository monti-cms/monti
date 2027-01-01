import type { Block } from "@monti-cms/core";

// 캡처 카드에 적거나 올린 것을 조각으로 바꾸는 계산.

/** 새 탭으로 열거나 그림으로 불러도 되는 바깥 주소인지: 제어 문자 없는 `http://` · `https://` 주소만이다. */
export function isSafeExternalUrl(value: string | null): value is string {
	return value !== null && /^https?:\/\//i.test(value) && !/\p{Cc}/u.test(value) && URL.canParse(value);
}

export type OmniInput = { kind: "empty" } | { kind: "link"; url: string } | { kind: "memo"; text: string };

/** 한 줄 입력이 주소 하나인지 메모인지 가른다. */
export function parseOmniInput(value: string): OmniInput {
	const text = value.trim();
	if (text === "") return { kind: "empty" };
	// 뒤에 말이 붙은 주소는 그 말까지 남도록 메모로 둔다.
	if (!/\s/.test(text) && isSafeExternalUrl(text)) return { kind: "link", url: text };
	return { kind: "memo", text };
}

/** 여러 줄 입력에서 독립된 한 줄이 안전한 URL이면 그 첫 주소를 뽑는다. */
export function extractLinkUrl(value: string): string | null {
	for (const raw of value.split(/\r?\n/)) {
		const line = raw.trim();
		if (line !== "" && !/\s/.test(line) && isSafeExternalUrl(line)) return line;
	}
	return null;
}

/**
 * 적은 차례대로 줄마다 문단 하나. 링크로 뽑은 줄은 주소를 그대로 보이는 링크가 된다. 미리보기가 따라간 최종 주소는 적은 것과
 * 다를 수 있어, 조각의 `link.url`과 어긋나지 않도록 저장할 주소(`href`)를 적는다.
 */
export function captureParagraphs(value: string, extractedUrl: string | null, href = extractedUrl): Block[] {
	const lines = value.split(/\r?\n/).map((line) => line.trim());
	return lines.filter(Boolean).map((line) => ({
		id: crypto.randomUUID(),
		type: "paragraph",
		content: [
			href !== null && line === extractedUrl
				? { type: "text", text: href, marks: [{ type: "link", href }] }
				: { type: "text", text: line },
		],
	}));
}

/** 올린 파일 하나를 담는 블록. */
export function mediaBlockForUpload(file: { id: string; mime_type: string }): Block {
	const type = file.mime_type.startsWith("image/") ? "image" : "file";
	return { id: crypto.randomUUID(), type, attrs: { mediaId: file.id } };
}
