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

/** 여러 줄 입력에서 링크로 뽑힌 줄만 빼고 남은 메모 문단 줄들을 추린다. */
export function memoParagraphsOf(value: string, extractedUrl: string | null): string[] {
	let skipped = false;
	const lines: string[] = [];
	for (const raw of value.split(/\r?\n/)) {
		const line = raw.trim();
		if (!skipped && extractedUrl !== null && line === extractedUrl) {
			skipped = true;
			continue;
		}
		if (line !== "") lines.push(line);
	}
	return lines;
}

/** 올린 파일 하나를 담는 블록. */
export function mediaBlockForUpload(file: { id: string; mime_type: string }): Block {
	const type = file.mime_type.startsWith("image/") ? "image" : "file";
	return { id: crypto.randomUUID(), type, attrs: { mediaId: file.id } };
}
