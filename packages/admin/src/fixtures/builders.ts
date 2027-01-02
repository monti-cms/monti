import type {
	CoreApiKey as ApiKey,
	Block,
	Doc,
	CoreEntry as Entry,
	CoreFolder as Folder,
	CoreMediaDetail as MediaDetail,
	PublicationState,
	Schema,
	CoreTemplate as Template,
	CoreTrashItem as TrashItem,
} from "../data/types.ts";

// 데모 데이터의 모양과, 시나리오마다 함께 쓰는 재료(글 · 폴더 · 파일 · 키 하나를 만드는 함수).

/** 사이트 설정 탭의 값 가운데 core `config`(`name`)에 없는 것. */
interface SiteRules {
	voice: string;
	/** 주소 앞에 언어를 붙이는 때: 안 함, 번역 글에만, 또는 원문까지 늘. */
	localeInUrl: "never" | "translated" | "always";
}

/** 발행본 스냅샷(발행본 보기 · 발행본으로 초안 되돌리기에 쓴다). */
export interface PublishedSnapshot {
	slug: string | null;
	fields: Record<string, unknown>;
	body: Doc | null;
	published_at: Date;
	updated_at: Date;
	/** 동기화된 작업본의 내부 revision(기존 정적 픽스처는 처음 준비할 때 채운다). */
	sourceRevision?: string | null;
}

/** 글이 언어마다 따로 갖는 값(core `<collection>_data`의 작업본 한 줄). */
export type EntryCopy = Pick<
	Entry,
	| "slug"
	| "fields"
	| "body"
	| "published_at"
	| "published_updated_at"
	| "created_at"
	| "updated_at"
	| "version"
	| "published_version"
>;

/** 번역하는 사람이 확인한 원문 값을 그때 모습 그대로 적은 기록(core `translation_seen`). */
export interface TranslationSeen {
	/** 확인한 필드마다 그 원문 값. */
	fields: Record<string, unknown>;
	/** 확인한 원문 본문 블록마다 그 기록, 블록 `id`로. */
	blocks: Record<string, { link?: string; exclude?: true; seen_value: Block }>;
}

/** 화면 하나가 받는 데모 데이터 전부. 글은 작업본(원문 언어)이고 `locales`가 언어별 상태다. */
export interface Fixtures {
	/** 메모리 어댑터 내부의 고수위와 컬렉션 세대. 정적 픽스처는 처음 준비할 때 채운다. */
	entryVersionClock?: { revision: string; epochs: Record<string, string> };
	siteName: string;
	/** 개발 서버 여부(`config.dev`). `true`일 때만 `config.update`·`schema.update`를 허용한다. */
	dev: boolean;
	/** 파일 저장소가 있는 사이트인지(`config.storage`). */
	storage: boolean;
	/** 사이트 설정의 말투와 규칙 · 주소의 언어 표시. core의 `config`에는 아직 없는 값이라 데모에서만 쥔다. */
	siteRules: SiteRules;
	admin: { id: string; email: string };
	schema: Schema;
	entries: Entry[];
	folders: Folder[];
	media: MediaDetail[];
	trash: TrashItem[];
	/** 데모에서 휴지통으로 옮긴 파일의 원래 모습: 복원하면 미디어로 돌아간다. */
	trashedMedia: MediaDetail[];
	/** 데모에서 휴지통으로 옮긴 글의 원래 모습: 복원하면 글로 돌아간다. */
	trashedEntries: Entry[];
	/** 데모에서 휴지통으로 옮긴 폴더의 원래 모습: 복원하면 폴더로 돌아간다. */
	trashedFolders: Folder[];
	/** 발행본 스냅샷. 키는 `글 id:언어`이고, 글 id만 적은 키는 원문 언어의 발행본이다. */
	publishedSnapshots: Record<string, PublishedSnapshot>;
	/** 번역 언어의 작업본(글 id → 언어). `locales`에 있는데 여기 없는 언어나 생략한 값은 원문의 것을 보인다. */
	translations: Record<string, Record<string, Partial<EntryCopy>>>;
	/** 번역 언어의 확인 기록(글 id → 언어). 없으면 아무것도 확인하지 않은 것이다. */
	translationSeen: Record<string, Record<string, TranslationSeen>>;
	keys: ApiKey[];
	templates: Template[];
}

/** 데모의 "지금": 2026-12-11 09:41 KST. 데모 시각은 모두 이보다 앞이다. */
const FIXTURE_NOW = new Date(Date.UTC(2026, 11, 11, 0, 41));

const HOUR = 3_600_000;
export const before = (hours: number) => new Date(FIXTURE_NOW.getTime() - hours * HOUR);
export const idOf = (kind: number, n: number) =>
	`${kind.toString(16).padStart(8, "0")}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export function schemaOf(locales: string[]): Schema {
	return {
		locales,
		collections: {
			posts: {
				label: "글",
				body: true,
				fields: {
					title: { type: "text", label: "제목", required: true },
					summary: { type: "text", label: "요약" },
					cover: { type: "media", label: "대표 이미지" },
					tags: { type: "relation", to: "tags", many: true, label: "태그" },
				},
			},
			tags: { label: "태그", fields: { name: { type: "text", label: "이름", required: true } } },
		},
	};
}

/** 실제 날짜와 별개의 데모 사본 토큰. 원본 픽스처는 한 번 만들어 재사용한다. */
let fixtureRevision = 0n;
export function fixtureVersions(published = false) {
	const version = `v1:1:${++fixtureRevision}`;
	return { version, published_version: published ? `v1:1:${++fixtureRevision}` : null };
}

/** 글 하나: 첫 언어가 원문이다. */
export function entry(input: {
	n: number;
	collection: string;
	age: number;
	locales: Record<string, PublicationState>;
	fields: Record<string, unknown>;
	slug?: string | null;
	folder?: string | null;
	body?: Doc;
}): Entry {
	const [source] = Object.keys(input.locales);
	const published = input.locales[source] !== "draft";
	return {
		id: idOf(1, input.n),
		collection: input.collection,
		locale: source,
		source_locale: source,
		folder_id: input.folder ?? null,
		slug: input.slug === undefined ? `${input.collection}-${input.n}` : input.slug,
		published_at: published ? before(input.age + 30) : null,
		published_updated_at: published ? before(input.age + (input.locales[source] === "changed" ? 15 : 0)) : null,
		created_at: before(input.age + 48),
		updated_at: before(input.age),
		...fixtureVersions(published),
		locales: input.locales,
		fields: input.fields,
		...(input.body === undefined ? {} : { body: input.body }),
	};
}

export const folder = (n: number, scope: string, name: string, parent: string | null = null): Folder => ({
	id: idOf(2, n),
	scope,
	name,
	parent_id: parent,
	created_at: before(400 + n),
});

export function media(
	n: number,
	filename: string,
	mime: string,
	size: number,
	age: number,
	folderId: string | null = null,
) {
	const image = mime.startsWith("image/");
	const item: MediaDetail = {
		id: idOf(3, n),
		folder_id: folderId,
		key: idOf(3, n),
		filename,
		mime_type: mime,
		size,
		width: image ? 1600 : null,
		height: image ? 900 : null,
		created_at: before(age),
		updated_at: before(age),
		url: `/fixture-media/${image ? `picture-${(n % 4) + 1}.svg` : "file.svg"}`,
		uses: [],
	};
	return item;
}

export const key = (
	n: number,
	service: string,
	name: string,
	last4: string,
	age: number,
	base_url: string | null = null,
): ApiKey => ({
	id: idOf(4, n),
	service,
	name,
	last4,
	base_url,
	created_at: before(age),
});

export const POST_TITLES = [
	...[
		"블로그를 다시 만든 이유",
		"첫 글 쓰기",
		"폴더로 글 정리하기",
		"미디어 올리기",
		"번역 언어 더하기",
		"발행과 되돌리기",
	],
	...["태그로 묶기", "블로그 소개", "검색이 찾는 곳", "사이트 이름 바꾸기", "API 키 넣기", "휴지통에서 되살리기"],
	...["본문 블록 둘러보기", "코드 블록 쓰기", "표 넣기", "각주 달기", "그림과 캡션", "인용과 구분선"],
	...["초안과 발행본", "바뀐 글 다시 발행하기", "언어별 주소", "여러 글 옮기기", "템플릿으로 시작하기", "빠른 길잡이"],
	...["자주 묻는 것", "다음 판에서 바뀌는 것"],
];
export const STATES = ["draft", "published", "changed", "published"] as const;

/** 이름마다 태그 하나(n 2001부터). */
export function tagEntries(names: readonly string[], second: string): Entry[] {
	return names.map((name, index) =>
		entry({
			n: 2001 + index,
			collection: "tags",
			age: 200 + index * 7,
			slug: `tag-${index + 1}`,
			locales: index % 2 === 0 ? { ko: "published", [second]: "published" } : { ko: "published" },
			fields: { name },
		}),
	);
}

/** `index`번째 태그의 id. 태그가 `count`개면 그 안에서 돈다. */
export const tagId = (index: number, count: number) => idOf(1, 2001 + (index % count));
