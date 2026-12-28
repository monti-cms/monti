import type { SeoFollows, SeoLimits, SeoPresetOptions, SeoValues } from "./types.ts";

// 서버 코드와 브라우저의 관리자 화면이 함께 쓰는 상수와 순수 계산. 코어의 런타임을 가져오지 않는다.

/** `seoFields`가 만드는 필드의 이름. */
export const SEO_FIELDS = {
	title: "seo_title",
	description: "seo_description",
	image: "seo_image",
	canonical: "seo_canonical",
	noindex: "seo_noindex",
} as const;

export const SEO_FOLLOWS = { title: "title", description: "summary", image: "cover" } as const;

export const SEO_LIMITS = { title: 60, description: 160 } as const;

/** 잘못된 권장 길이를 거절하는 오류의 말. */
export const INVALID_LIMITS = "limits의 title과 description은 1 이상의 정수여야 한다";

/** 기본값을 채운 권장 길이. 1 이상의 정수가 아닌 값이 있으면 `null`이다. */
export function limitsOf({ limits }: SeoPresetOptions): SeoLimits | null {
	const title = limits?.title ?? SEO_LIMITS.title;
	const description = limits?.description ?? SEO_LIMITS.description;
	const isValid = [title, description].every((limit) => Number.isInteger(limit) && limit > 0);
	return isValid ? { title, description } : null;
}

/** 기본값을 채운 폴백 필드 이름. */
export function followsOf({ follows }: SeoPresetOptions): SeoFollows {
	return {
		title: follows?.title ?? SEO_FOLLOWS.title,
		description: follows?.description ?? SEO_FOLLOWS.description,
		image: follows?.image ?? SEO_FOLLOWS.image,
	};
}

type Fields = Record<string, unknown>;

/** 프로토타입에서 물려받은 값은 없는 것으로 보고 자체 속성만 읽는다. */
function ownValue(fields: Fields, name: string): unknown {
	return Object.hasOwn(fields, name) ? fields[name] : undefined;
}

/** 앞뒤 공백을 뗀 글자. 글자가 아니거나 비어 있으면 `undefined`다. */
export function textOf(fields: Fields, name: string): string | undefined {
	const value = ownValue(fields, name);
	const text = typeof value === "string" ? value.trim() : "";
	return text === "" ? undefined : text;
}

/** 코어의 미디어 작업이 받는 id(`z.uuid()`)와 같은 규격. 브라우저가 함께 쓰는 코드라 `zod`를 가져오지 않고 적는다. */
const UUID =
	/^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/;

/** 미디어 id. 폴백 필드가 텍스트 필드일 수도 있으므로 UUID가 아닌 글자는 없는 것으로 본다. */
function mediaIdOf(fields: Fields, name: string): string | undefined {
	const id = textOf(fields, name);
	return id !== undefined && UUID.test(id) ? id : undefined;
}

/** 글의 필드에서 바로 읽는 SEO 값: 제목 · 설명 · 이미지 id는 비어 있으면 폴백 필드의 값이다. */
export function fieldValuesOf(
	fields: Fields,
	follows: SeoFollows,
): Partial<Pick<SeoValues, "title" | "description" | "imageId" | "canonical">> & Pick<SeoValues, "noindex"> {
	return {
		title: textOf(fields, SEO_FIELDS.title) ?? textOf(fields, follows.title),
		description: textOf(fields, SEO_FIELDS.description) ?? textOf(fields, follows.description),
		imageId: mediaIdOf(fields, SEO_FIELDS.image) ?? mediaIdOf(fields, follows.image),
		canonical: safeUrl(ownValue(fields, SEO_FIELDS.canonical)),
		noindex: ownValue(fields, SEO_FIELDS.noindex) === true,
	};
}

/** ASCII 제어 문자가 있는지. 브라우저는 주소 속의 탭과 줄바꿈을 지우고 읽으므로 앞뒤에 있어도 위험하다. */
function hasControlCharacter(value: string): boolean {
	return [...value].some((char) => char <= "\u001f" || char === "\u007f");
}

/** 사이트 안의 경로를 풀어 보는 기준 출처. */
const BASE = "http://monti.invalid";

/** `/`로 시작하고 다른 출처로 나가지 않는 경로인지. */
function isInnerPath(url: string): boolean {
	return /^\/(?!\/)/.test(url) && URL.canParse(url, BASE) && new URL(url, BASE).origin === BASE;
}

/** 호스트가 있는 `http(s)` 절대 주소인지. */
function isWebAddress(url: string): boolean {
	if (!URL.canParse(url)) return false;
	const { protocol, hostname } = new URL(url);
	return (protocol === "http:" || protocol === "https:") && hostname !== "";
}

/** 앞뒤 일반 공백을 뗀 안전한 주소(사이트 안의 경로나 `http(s)` 주소). 안전하지 않으면 `undefined`다. */
export function safeUrl(value: unknown): string | undefined {
	if (typeof value !== "string" || value.includes("\\") || hasControlCharacter(value)) return undefined;
	const [url, ...rest] = value.split(" ").filter((part) => part !== "");
	if (url === undefined || rest.length > 0) return undefined;
	return isInnerPath(url) || isWebAddress(url) ? url : undefined;
}

/** `hreflang`의 키로 쓸 수 있는 언어인지. 객체의 기본 속성 이름은 프로토타입을 건드릴 수 있어 막는다. */
export function isSafeLocale(locale: unknown): locale is string {
	if (typeof locale !== "string" || locale === "" || hasControlCharacter(locale)) return false;
	return locale !== "prototype" && !(locale in Object.prototype);
}

/** 값이 `undefined`인 키를 뺀 객체. */
export function withoutEmpty<T extends object>(value: T): T {
	return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}
