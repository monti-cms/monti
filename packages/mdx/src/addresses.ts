/** `core`의 `validate-doc.ts`가 링크에 허용하는 주소와 같다. */
const SAFE_URL = /^(?:https?:|mailto:|#|\/(?![/\\]))/i;

/** `core`가 `mediaId`에 요구하는 UUID. */
const MEDIA =
	/^media:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/i;

/** 링크 · 이미지 · 파일의 주소로 써도 안전한지. 제어 문자는 `//host`를 숨길 수 있어 함께 막는다. */
export function isSafeUrl(url: string): boolean {
	return SAFE_URL.test(url) && [...url].every((character) => character > "\u001f" && character !== "\u007f");
}

/** `media:<uuid>` 주소가 가리키는 미디어의 id. */
export function mediaIdOf(url: string): string | undefined {
	return MEDIA.exec(url)?.[1];
}

/** 미디어의 id를 적는 기본 주소. */
export function mediaAddress(id: string): string {
	return `media:${id}`;
}
