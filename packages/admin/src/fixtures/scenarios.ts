import type {
	ApiKey,
	Doc,
	Entry,
	Folder,
	MediaDetail,
	PublicationState,
	Schema,
	Template,
	TrashItem,
} from "../data/types.ts";
import { rebuiltDoc, richDoc, shortDoc } from "./docs.ts";

/** 데모 데이터 한 벌(plan §3.4). 값의 타입은 모두 core에서 뽑은 것이다. */
export type Scenario = "default" | "extreme" | "empty";

const SCENARIOS: readonly Scenario[] = ["default", "extreme", "empty"];

/** 사이트 설정 탭의 값 가운데 core `config`(`name`)에 없는 것. */
interface SiteRules {
	voice: string;
	/** 주소 앞에 언어를 붙이는 때: 안 함, 번역 글에만, 또는 원문까지 늘. */
	localeInUrl: "never" | "translated" | "always";
}

/** 발행본 스냅샷(발행본 보기 · 발행본으로 초안 되돌리기에 쓴다). */
interface PublishedSnapshot {
	slug: string | null;
	fields: Record<string, unknown>;
	body: Doc | null;
	published_at: Date;
}

/** 글의 번역 언어 하나에 저장된 상태. */
interface StoredTranslation {
	title: string;
	titleUntranslated: boolean;
	body: Doc;
	blocks: Record<
		string,
		{
			state: "translated" | "untranslated" | "follow" | "changed" | "added" | "removed" | "excluded";
			beforeText?: string;
			proposal?: string;
		}
	>;
}

const RULES: SiteRules = {
	voice: "존댓말로, 짧은 문장으로 씁니다. 제품 이름은 영어 그대로 둡니다.",
	localeInUrl: "translated",
};

/** 화면 하나가 받는 데모 데이터 전부. 글은 작업본(원문 언어)이고 `locales`가 언어별 상태다. */
export interface Fixtures {
	siteName: string;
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
	/** 발행된 글의 발행본 스냅샷(entryId 기준). */
	publishedSnapshots: Record<string, PublishedSnapshot>;
	/** 글별 번역본 저장소(`entryId` → `locale` → 번역 상태). */
	translations: Record<string, Record<string, StoredTranslation>>;
	keys: ApiKey[];
	templates: Template[];
}

/** 데모의 "지금": 2026-12-11 09:41 KST. 데모 시각은 모두 이보다 앞이다. */
const FIXTURE_NOW = new Date(Date.UTC(2026, 11, 11, 0, 41));

const HOUR = 3_600_000;
const before = (hours: number) => new Date(FIXTURE_NOW.getTime() - hours * HOUR);
const idOf = (kind: number, n: number) =>
	`${kind.toString(16).padStart(8, "0")}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

const DEFAULT_LOCALES = ["ko", "en", "ja", "de"];
const EXTREME_LOCALES = [
	...["ko", "en", "ja", "zh-Hans", "zh-Hant", "de", "fr", "es", "it"],
	...["pt-BR", "ru", "ar", "hi", "th", "vi", "id", "tr", "pl"],
];

function schemaOf(locales: string[]): Schema {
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

/** 글 하나: 첫 언어가 원문이다. */
function entry(input: {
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
		created_at: before(input.age + 48),
		updated_at: before(input.age),
		locales: input.locales,
		fields: input.fields,
		...(input.body === undefined ? {} : { body: input.body }),
	};
}

const folder = (n: number, scope: string, name: string, parent: string | null = null): Folder => ({
	id: idOf(2, n),
	scope,
	name,
	parent_id: parent,
	created_at: before(400 + n),
});

function media(n: number, filename: string, mime: string, size: number, age: number, folderId: string | null = null) {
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

const key = (n: number, service: string, name: string, last4: string, age: number): ApiKey => ({
	id: idOf(4, n),
	service,
	name,
	last4,
	created_at: before(age),
});

const POST_TITLES = [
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
const TAGS = ["안내", "소식", "리뷰", "기술", "디자인", "번역", "사진", "메모"];
const STATES = ["draft", "published", "changed", "published"] as const;

/** 태그 8개(n 2001부터). */
function tagEntries(second: string): Entry[] {
	return TAGS.map((name, index) =>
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

const tagId = (index: number) => idOf(1, 2001 + (index % TAGS.length));

function defaultFixtures(): Fixtures {
	const folders = [
		folder(1, "posts", "안내"),
		folder(2, "posts", "국내", idOf(2, 1)),
		folder(3, "posts", "소식"),
		folder(4, "media", "표지"),
		folder(5, "media", "인물"),
		folder(6, "media", "문서"),
	];
	const files = [
		media(1, "cover-spring.jpg", "image/jpeg", 482_113, 20, idOf(2, 4)),
		media(2, "cover-summer.jpg", "image/jpeg", 512_004, 44, idOf(2, 4)),
		media(3, "cover-autumn.png", "image/png", 1_204_551, 70, idOf(2, 4)),
		media(4, "cover-winter.webp", "image/webp", 230_871, 96, idOf(2, 4)),
		media(5, "kim-haneul.jpg", "image/jpeg", 88_201, 120, idOf(2, 5)),
		media(6, "guide.pdf", "application/pdf", 2_400_112, 150, idOf(2, 6)),
		media(7, "price-table.csv", "text/csv", 4_210, 170, idOf(2, 6)),
		media(8, "intro.mp4", "video/mp4", 38_400_000, 190),
		media(9, "podcast-01.mp3", "audio/mpeg", 12_800_000, 210),
		media(10, "logo.svg", "image/svg+xml", 3_120, 400),
		media(11, "screenshot-editor.png", "image/png", 640_222, 440),
	];
	const posts = POST_TITLES.map((title, index) => {
		const locales: Record<string, PublicationState> = { ko: STATES[index % 4] };
		// 맨 앞 글(시안의 글)은 원문 초안 하나뿐이고 번역이 아직 없다.
		if (index > 0) {
			if (index % 3 === 0) locales.en = index % 2 === 0 ? "published" : "draft";
			if (index % 5 === 0) locales.ja = "draft";
			if (index % 7 === 0) locales.de = "changed";
		}
		return entry({
			n: index + 1,
			collection: "posts",
			age: index * 9 + 1,
			slug: index === 0 ? "why-i-rebuilt" : index === 3 ? null : `post-${index + 1}`,
			folder: index < 4 ? idOf(2, 1) : index < 6 ? idOf(2, 2) : index < 10 ? idOf(2, 3) : null,
			locales,
			body: index === 0 ? rebuiltDoc(files[10].id) : index === 12 ? richDoc(files[0].id) : shortDoc(title),
			fields: {
				title,
				summary: index === 0 ? "" : index % 2 === 0 ? `${title}에 대한 짧은 요약` : "",
				cover:
					index < 4
						? files[index].id
						: index === 10 || index === 12 || index === 15 || index === 18
							? files[(index - 10) % 4].id
							: null,
				tags: [tagId(index), tagId(index + 3)],
			},
		});
	});
	for (const [index, file] of files.slice(0, 4).entries()) {
		file.uses.push({ source_kind: "entry", source_id: posts[index].id, field_path: "cover" });
	}
	files[10].uses.push({ source_kind: "entry", source_id: posts[0].id, field_path: "body[0]" });
	const publishedSnapshots: Record<string, PublishedSnapshot> = {};
	for (const post of posts) {
		if (post.published_at === null) continue;
		const srcState = post.locales[post.source_locale];
		const baseTitle = String(post.fields.title ?? "");
		publishedSnapshots[post.id] = {
			slug: post.slug,
			fields: structuredClone(post.fields),
			body:
				srcState === "changed"
					? shortDoc(`${baseTitle} — 이전에 발행한 본문 내용입니다.`)
					: post.body
						? structuredClone(post.body)
						: null,
			published_at: post.published_at,
		};
	}
	return {
		siteName: "Monti 블로그",
		siteRules: RULES,
		admin: { id: idOf(9, 1), email: "admin@example.dev" },
		schema: schemaOf(DEFAULT_LOCALES),
		entries: [...posts, ...tagEntries("en")],
		folders,
		media: files,
		trash: [
			{ kind: "entry", id: idOf(1, 901), name: "old-notice", trashed_at: before(30) },
			{ kind: "entry", id: idOf(1, 902), name: null, trashed_at: before(100) },
			{ kind: "media", id: idOf(3, 901), name: "banner-wide.png", trashed_at: before(170) },
		],
		// 휴지통 줄의 원래 모습: 복원하면 돌아간다.
		trashedMedia: [media(901, "banner-wide.png", "image/png", 312_400, 170)],
		trashedEntries: [
			entry({
				n: 901,
				collection: "posts",
				age: 30,
				slug: "old-notice",
				locales: { ko: "published" },
				body: shortDoc("old-notice"),
				fields: { title: "old-notice" },
			}),
			entry({ n: 902, collection: "posts", age: 100, slug: null, locales: { ko: "draft" }, fields: {} }),
		],
		trashedFolders: [],
		publishedSnapshots,
		translations: {},
		keys: [
			key(1, "openai", "작업용 OpenAI", "a1F9", 300),
			key(2, "anthropic", "Claude", "Zq07", 200),
			key(3, "openrouter", "예전 키", "0000", 900),
		],
		templates: [
			{
				id: idOf(5, 1),
				collection: "posts",
				name: "공지 틀",
				content: shortDoc("공지"),
				created_at: before(130),
				updated_at: before(30),
			},
			{
				id: idOf(5, 2),
				collection: "posts",
				name: "리뷰 틀",
				content: shortDoc("리뷰"),
				created_at: before(160),
				updated_at: before(60),
			},
		],
	};
}

/** 극단 사례(plan §3.4): 언어 18개, 200자 제목, 띄어쓰기 없는 120자 슬러그, 제목 없는 초안, 글 1,000개, 폴더 깊이 6, 큰 · 긴 이름 미디어, 키 30개, 휴지통 500개. */
function extremeFixtures(): Fixtures {
	const folders: Folder[] = [];
	for (let level = 1; level <= 6; level += 1) {
		const name = `${level}단계 폴더 이름이 꽤 길어서 사이드바에서 줄을 바꿉니다`;
		folders.push(folder(level, "posts", name, level === 1 ? null : idOf(2, level - 1)));
	}
	const longTitle = "아주 긴 제목 ".repeat(40).slice(0, 200);
	const longSlug = "averyveryverylongslugwithoutanyspacesorhyphens".repeat(3).slice(0, 120);
	const mixed = Object.fromEntries(EXTREME_LOCALES.map((locale, index) => [locale, STATES[index % 4]]));
	const posts = Array.from({ length: 1000 }, (_, index) =>
		entry({
			n: index + 1,
			collection: "posts",
			age: index * 0.7 + 1,
			slug: index === 0 ? longSlug : index === 1 ? null : `post-${index + 1}`,
			folder: index % 50 === 0 ? idOf(2, ((index / 50) % 6) + 1) : null,
			locales: index === 2 ? mixed : { ko: STATES[index % 4], ...(index % 4 === 0 ? { en: "draft" } : {}) },
			fields: {
				title: index === 0 ? longTitle : index === 1 ? "" : `${POST_TITLES[index % POST_TITLES.length]} ${index + 1}`,
				tags: [tagId(index)],
			},
		}),
	);
	const longName = `${"아주-긴-파일-이름-".repeat(12)}final-final-v2.png`;
	const extremeMedia = [
		media(1, longName, "image/png", 48_200_000, 3),
		media(2, "raw-footage-4k.mov", "video/quicktime", 4_812_000_000, 5),
		...Array.from({ length: 60 }, (_, index) =>
			media(index + 3, `photo-${index + 1}.jpg`, "image/jpeg", 300_000 + index * 997, 10 + index),
		),
	];
	// 첫 파일에 긴 제목 글 포함 18건 사용처(글 16 + 템플릿 2), 둘째 파일에 3건을 연결해 extreme 패널 스크롤·말줄임을 검증한다.
	for (let i = 0; i < 16; i++) {
		extremeMedia[0].uses.push({
			source_kind: "entry",
			source_id: posts[i].id,
			field_path: i === 0 ? "cover" : "body[0]",
		});
	}
	extremeMedia[0].uses.push(
		{ source_kind: "template", source_id: idOf(5, 1), field_path: "content" },
		{ source_kind: "template", source_id: idOf(5, 2), field_path: "content" },
	);
	for (let i = 0; i < 3; i++) {
		extremeMedia[1].uses.push({ source_kind: "entry", source_id: posts[i].id, field_path: "body[1]" });
	}
	return {
		siteName: "아주 긴 이름의 사이트라서 사이드바 머리에서 잘리는 Monti 블로그",
		siteRules: { voice: "아주 긴 규칙입니다. ".repeat(30), localeInUrl: "always" },
		admin: { id: idOf(9, 1), email: "a-very-long-administrator-address@example-company-domain.dev" },
		schema: schemaOf(EXTREME_LOCALES),
		entries: [...posts, ...tagEntries("en")],
		folders,
		media: extremeMedia,
		trash: Array.from({ length: 500 }, (_, index) => ({
			kind: (["entry", "folder", "media"] as const)[index % 3],
			id: idOf(7, index + 1),
			name: index % 10 === 0 ? null : `trashed-${index + 1}`,
			trashed_at: before(index * 1.3),
		})),
		trashedMedia: [],
		trashedEntries: [],
		trashedFolders: [],
		publishedSnapshots: {},
		translations: {},
		keys: [
			key(
				1,
				"openai-compatible-self-hosted-inference-gateway-for-the-editorial-team",
				"길게 이름 붙인 서비스의 키",
				"9xQ2",
				10,
			),
			...Array.from({ length: 29 }, (_, index) =>
				key(
					index + 2,
					["openai", "anthropic", "google", "openrouter"][index % 4],
					`키 ${index + 1}`,
					String(1000 + index),
					20 + index,
				),
			),
		],
		templates: [],
	};
}

function emptyFixtures(): Fixtures {
	return {
		siteName: "Monti 블로그",
		siteRules: { voice: "", localeInUrl: "translated" },
		admin: { id: idOf(9, 1), email: "admin@example.dev" },
		schema: schemaOf(DEFAULT_LOCALES),
		entries: [],
		folders: [],
		media: [],
		trash: [],
		trashedMedia: [],
		trashedEntries: [],
		trashedFolders: [],
		publishedSnapshots: {},
		translations: {},
		keys: [],
		templates: [],
	};
}

const BUILD: Record<Scenario, () => Fixtures> = {
	default: defaultFixtures,
	extreme: extremeFixtures,
	empty: emptyFixtures,
};
const built = new Map<Scenario, Fixtures>();

/** 시나리오의 데모 데이터(한 번 만들어 다시 쓴다). 화면은 이것을 고치지 않는다. */
export function fixturesOf(scenario: Scenario): Fixtures {
	let found = built.get(scenario);
	if (found === undefined) {
		found = BUILD[scenario]();
		built.set(scenario, found);
	}
	return found;
}

/** `?scenario=` 값. 모르는 값이면 default. */
export function scenarioOf(search: string): Scenario {
	const value = new URLSearchParams(search).get("scenario");
	return SCENARIOS.find((scenario) => scenario === value) ?? "default";
}
