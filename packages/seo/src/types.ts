// 공개 타입. 내부 파일을 가져오지 않는다.

/** 검색 결과에서 잘리지 않는 권장 글자 수. 넘어도 저장은 되고 편집기가 알린다. */
export interface SeoLimits {
	title: number;
	description: number;
}

/** SEO 값이 비어 있을 때 대신 읽는 컬렉션의 필드 이름. */
export interface SeoFollows {
	title: string;
	description: string;
	image: string;
}

/** `seoFields` · `seoOf` · `createSeoAdminPlugin`에 똑같이 넘기는 사이트의 설정. */
export interface SeoPresetOptions {
	limits?: Partial<SeoLimits>;
	follows?: Partial<SeoFollows>;
}

export interface SeoFieldsOptions extends SeoPresetOptions {
	/** 필드 라벨과 설명의 언어. 기본은 한국어다. */
	language?: "ko" | "en";
}

/** 공유 이미지. `src`는 `/`로 시작하는 사이트 안의 경로이거나 `http(s)` 주소다. */
export interface SeoImage {
	src: string;
	width?: number;
	height?: number;
	alt?: string;
}

/** 미디어 id로 공유 이미지를 찾는 함수나 맵. 없으면 `null`이나 `undefined`다. */
export type SeoMediaLookup = ((id: string) => SeoImage | null | undefined) | ReadonlyMap<string, SeoImage>;

export interface SeoOfOptions extends SeoPresetOptions {
	media?: SeoMediaLookup;
}

/** 글 하나의 SEO 값. 비어 있는 값은 키가 없다. */
export interface SeoValues {
	/** SEO 제목. 비어 있으면 `follows.title` 필드, 그것도 비어 있으면 빈 글자다. */
	title: string;
	description?: string;
	/** 공유 이미지의 미디어 id. */
	imageId?: string;
	/** `media`로 찾은 공유 이미지. */
	image?: SeoImage;
	canonical?: string;
	/** 검색 엔진에 이 페이지를 빼 달라고 한다. */
	noindex: boolean;
}

/** 같은 페이지의 다른 언어 주소. */
export interface PageTranslation {
	locale: string;
	path: string | null;
}

/** `pageMetadata`가 받는 페이지. `seoOf`가 돌려준 값을 그대로 펼쳐 넣는다. */
export interface PageMeta {
	title: string;
	description?: string;
	image?: SeoImage;
	/** 글쓴이가 정한 대표 주소. 없으면 `path`가 대표 주소다. */
	canonical?: string;
	noindex?: boolean;
	locale: string;
	/** 이 페이지의 주소. 주소가 없는 페이지면 `null`이거나 없다. */
	path?: string | null;
	translations?: readonly PageTranslation[];
}

interface MetadataImage {
	url: string;
	width?: number;
	height?: number;
	alt?: string;
}

/** Next.js `Metadata`에 그대로 대입할 수 있는 메타데이터. 비어 있는 값은 키가 없다. */
export interface PageMetadata {
	title: string;
	description?: string;
	alternates?: { canonical: string; languages?: Record<string, string> };
	robots?: { index: false };
	openGraph: { title: string; description?: string; url?: string; images?: MetadataImage[] };
	twitter: {
		card: "summary" | "summary_large_image";
		title: string;
		description?: string;
		images?: MetadataImage[];
	};
}
