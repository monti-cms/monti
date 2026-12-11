import type { Doc } from "@monti-cms/core";
import type { Out, Schema } from "../types.ts";
import { richDoc, shortDoc } from "./docs.ts";
import type { Copy, EntryRow, FixtureState, FolderRow, KeyRow, MediaRow } from "./state.ts";
import { idFactory, type Uuid } from "./util.ts";

/** fixture 시나리오(plan §3.4). `errors:*`는 default 데이터에 실패 하나를 더한다. */
export type Scenario = "default" | "extreme" | "empty" | "errors:read" | "errors:conflict" | "errors:unauthorized";

export const SCENARIOS: readonly Scenario[] = [
	"default",
	"extreme",
	"empty",
	"errors:read",
	"errors:conflict",
	"errors:unauthorized",
];

/** 시나리오의 "지금": 2026-12-11 09:41 KST. 시드 시각은 모두 이보다 앞이다. */
export const FIXTURE_NOW = new Date(Date.UTC(2026, 11, 11, 0, 41));

/** fixture 관리자의 로그인 정보(로그인 화면에서 쓴다). */
export const FIXTURE_ADMIN = { email: "admin@example.dev", password: "monti-admin" } as const;

const HOUR = 3_600_000;
const before = (hours: number) => new Date(FIXTURE_NOW.getTime() - hours * HOUR);

const DEFAULT_LOCALES = ["ko", "en", "ja", "de"];
const EXTREME_LOCALES = [
	"ko",
	"en",
	"ja",
	"zh-Hans",
	"zh-Hant",
	"de",
	"fr",
	"es",
	"it",
	"pt-BR",
	"ru",
	"ar",
	"hi",
	"th",
	"vi",
	"id",
	"tr",
	"pl",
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
					cover: { type: "media", label: "표지" },
					tags: { type: "relation", to: "tags", many: true, label: "태그" },
					author: { type: "relation", to: "people", label: "글쓴이" },
					featured: { type: "boolean", label: "추천" },
				},
			},
			tags: { label: "태그", fields: { name: { type: "text", label: "이름", required: true } } },
			people: {
				label: "사람",
				fields: {
					name: { type: "text", label: "이름", required: true },
					role: { type: "select", label: "역할", options: ["editor", "writer"] },
				},
			},
		},
	};
}

/** 시드를 쌓는 도구: 같은 시나리오는 늘 같은 id와 시각을 갖는다. */
class Seed {
	readonly state: FixtureState;
	private readonly entryId = idFactory(1);
	private readonly folderId = idFactory(2);
	private readonly mediaId = idFactory(3);
	private readonly keyId = idFactory(4);
	private readonly templateId = idFactory(5);

	constructor(locales: string[], signedIn = true) {
		this.state = {
			schema: schemaOf(locales),
			config: { name: "Monti 블로그", dev: true },
			entries: new Map(),
			folders: new Map(),
			media: new Map(),
			keys: new Map(),
			templates: new Map(),
			seen: new Map(),
			admin: { id: "00000000-0000-4000-8000-0000000000ad", ...FIXTURE_ADMIN },
			signedIn,
			uploads: new Map(),
		};
	}

	folder(scope: string, name: string, parent: string | null = null): Uuid {
		const id = this.folderId();
		const folder: FolderRow = { id, scope, name, parent_id: parent, created_at: before(400), trashed_at: null };
		this.state.folders.set(id, folder);
		return id;
	}

	/**
	 * 글 하나. `locales`는 언어마다 상태: draft(작업본만), published(같음), changed(발행 뒤 고침). 첫 언어가 원문이다.
	 */
	entry(input: {
		collection: string;
		age: number;
		locales: Record<string, "draft" | "published" | "changed">;
		fields: (locale: string) => Record<string, unknown>;
		slug?: string | null;
		body?: Doc;
		folder?: string | null;
		trashed?: number;
	}): Uuid {
		const id = this.entryId();
		const row: EntryRow = {
			id,
			collection: input.collection,
			source_locale: Object.keys(input.locales)[0],
			folder_id: input.folder ?? null,
			trashed_at: input.trashed === undefined ? null : before(input.trashed),
			locales: new Map(),
		};
		for (const [index, [locale, state]] of Object.entries(input.locales).entries()) {
			const created = before(input.age + 48 + index);
			const updated = before(input.age + index * 0.5);
			const slug = input.slug === undefined ? `${input.collection}-${this.state.entries.size + 1}` : input.slug;
			const draft: Copy = { slug, fields: input.fields(locale), created_at: created, updated_at: updated };
			if (input.body !== undefined) draft.body = input.body;
			const published =
				state === "draft"
					? undefined
					: { ...draft, updated_at: state === "changed" ? before(input.age + 24) : updated };
			row.locales.set(locale, { draft, published, published_at: state === "draft" ? null : before(input.age + 30) });
		}
		this.state.entries.set(id, row);
		return id;
	}

	media(filename: string, mime: string, size: number, age: number, folder: string | null = null): Uuid {
		const id = this.mediaId();
		const image = mime.startsWith("image/");
		const row: MediaRow = {
			id,
			folder_id: folder,
			key: id,
			filename,
			mime_type: mime,
			size,
			width: image ? 1600 : null,
			height: image ? 900 : null,
			created_at: before(age),
			updated_at: before(age),
			url: `/fixture-media/${image ? `picture-${(this.state.media.size % 4) + 1}.svg` : "file.svg"}`,
			uses: [],
			trashed_at: null,
		};
		this.state.media.set(id, row);
		return id;
	}

	key(service: string, name: string, last4: string, age: number, rejects = false): void {
		const key: KeyRow = {
			id: this.keyId(),
			service,
			name,
			last4,
			created_at: before(age),
			...(rejects ? { rejects } : {}),
		};
		this.state.keys.set(key.id, key);
	}

	template(collection: string, name: string, content: Doc, age: number): void {
		const template: Out<"templates", "get"> = {
			id: this.templateId(),
			collection,
			name,
			content,
			created_at: before(age + 100),
			updated_at: before(age),
		};
		this.state.templates.set(template.id, template);
	}
}

const POST_TITLES = [
	"Monti를 시작하며",
	"첫 글 쓰기",
	"폴더로 글 정리하기",
	"미디어 올리기",
	"번역 언어 더하기",
	"발행과 되돌리기",
	"태그로 묶기",
	"글쓴이 소개",
	"검색이 찾는 곳",
	"사이트 이름 바꾸기",
	"API 키 넣기",
	"휴지통에서 되살리기",
	"본문 블록 둘러보기",
	"코드 블록 쓰기",
	"표 넣기",
	"각주 달기",
	"그림과 캡션",
	"인용과 구분선",
	"초안과 발행본",
	"바뀐 글 다시 발행하기",
	"언어별 주소",
	"여러 글 옮기기",
	"템플릿으로 시작하기",
	"빠른 길잡이",
	"자주 묻는 것",
	"다음 판에서 바뀌는 것",
];
const TAGS = ["안내", "소식", "리뷰", "기술", "디자인", "번역", "사진", "메모"];
const PEOPLE = ["김하늘", "이도윤", "박서연", "최민준", "정유나", "Alex Kim"];

function seedPeopleAndTags(seed: Seed, locales: string[]) {
	const tags = TAGS.map((name, index) =>
		seed.entry({
			collection: "tags",
			age: 200 + index * 7,
			slug: `tag-${index + 1}`,
			locales: index % 2 === 0 ? { ko: "published", [locales[1]]: "published" } : { ko: "published" },
			fields: (locale) => ({ name: locale === "ko" ? name : `Tag ${index + 1}` }),
		}),
	);
	const people = PEOPLE.map((name, index) =>
		seed.entry({
			collection: "people",
			age: 300 + index * 11,
			slug: `person-${index + 1}`,
			locales: { ko: index === 5 ? "draft" : "published" },
			fields: () => ({ name, role: index < 2 ? "editor" : "writer" }),
		}),
	);
	return { tags, people };
}

const STATES = ["draft", "published", "changed", "published"] as const;

function seedDefault(seed: Seed): void {
	const guide = seed.folder("posts", "안내");
	const local = seed.folder("posts", "국내", guide);
	const news = seed.folder("posts", "소식");
	const covers = seed.folder("media", "표지");
	const portraits = seed.folder("media", "인물");
	const documents = seed.folder("media", "문서");
	const media = [
		seed.media("cover-spring.jpg", "image/jpeg", 482_113, 20, covers),
		seed.media("cover-summer.jpg", "image/jpeg", 512_004, 44, covers),
		seed.media("cover-autumn.png", "image/png", 1_204_551, 70, covers),
		seed.media("cover-winter.webp", "image/webp", 230_871, 96, covers),
		seed.media("kim-haneul.jpg", "image/jpeg", 88_201, 120, portraits),
		seed.media("guide.pdf", "application/pdf", 2_400_112, 150, documents),
		seed.media("price-table.csv", "text/csv", 4_210, 170, documents),
		seed.media("intro.mp4", "video/mp4", 38_400_000, 190),
		seed.media("podcast-01.mp3", "audio/mpeg", 12_800_000, 210),
		seed.media("logo.svg", "image/svg+xml", 3_120, 400),
		seed.media("banner-wide.png", "image/png", 980_331, 420),
		seed.media("screenshot-editor.png", "image/png", 640_222, 440),
	];
	const { tags, people } = seedPeopleAndTags(seed, DEFAULT_LOCALES);
	POST_TITLES.forEach((title, index) => {
		const locales: Record<string, (typeof STATES)[number]> = { ko: STATES[index % 4] };
		if (index % 3 === 0) locales.en = index % 2 === 0 ? "published" : "draft";
		if (index % 5 === 0) locales.ja = "draft";
		if (index % 7 === 0) locales.de = "changed";
		const id = seed.entry({
			collection: "posts",
			age: index * 9 + 1,
			slug: index === 3 ? null : `post-${index + 1}`,
			folder: index < 4 ? guide : index < 6 ? local : index < 10 ? news : null,
			locales,
			body: index === 0 ? richDoc(media[0]) : shortDoc(title),
			fields: (locale) => ({
				title: locale === "ko" ? title : `${title} (${locale})`,
				summary: index % 2 === 0 ? `${title}에 대한 짧은 요약` : "",
				cover: index < 4 ? media[index] : null,
				tags: [tags[index % tags.length], tags[(index + 3) % tags.length]],
				author: people[index % people.length],
				featured: index % 6 === 0,
			}),
		});
		if (index < 4)
			seed.state.media.get(media[index])?.uses.push({ source_kind: "entry", source_id: id, field_path: "cover" });
	});
	for (const [index, title] of ["지난 공지", "버린 초안", "옛 이벤트"].entries()) {
		seed.entry({
			collection: "posts",
			age: 500 + index,
			trashed: 30 + index * 70,
			locales: { ko: "draft" },
			slug: `old-${index + 1}`,
			fields: () => ({ title }),
		});
	}
	const trashedMedia = seed.state.media.get(media[10]);
	if (trashedMedia !== undefined) trashedMedia.trashed_at = before(12);
	seed.key("openai", "작업용 OpenAI", "a1F9", 300);
	seed.key("anthropic", "Claude", "Zq07", 200);
	seed.key("openrouter", "예전 키", "0000", 900, true);
	seed.template("posts", "공지 틀", shortDoc("공지"), 30);
	seed.template("posts", "리뷰 틀", shortDoc("리뷰"), 60);
}

/** 극단 사례(plan §3.4): 언어 18개, 200자 제목, 띄어쓰기 없는 120자 슬러그, 제목 없는 초안, 글 1,000개, 폴더 깊이 6, 큰 · 긴 이름 미디어, 키 30개, 휴지통 500개. */
function seedExtreme(seed: Seed): void {
	let parent: string | null = null;
	const depth: string[] = [];
	for (let level = 1; level <= 6; level += 1) {
		parent = seed.folder("posts", `${level}단계 폴더 이름이 꽤 길어서 사이드바에서 줄을 바꿉니다`, parent);
		depth.push(parent);
	}
	const { tags, people } = seedPeopleAndTags(seed, EXTREME_LOCALES);
	const longTitle = "아주 긴 제목 ".repeat(40).slice(0, 200);
	const longSlug = "averyveryverylongslugwithoutanyspacesorhyphens".repeat(3).slice(0, 120);
	const mixed = Object.fromEntries(EXTREME_LOCALES.map((locale, index) => [locale, STATES[index % 4]]));
	for (let index = 0; index < 1000; index += 1) {
		const special = index === 0 ? "long" : index === 1 ? "untitled" : index === 2 ? "locales" : undefined;
		seed.entry({
			collection: "posts",
			age: index * 0.7 + 1,
			slug: special === "long" ? longSlug : special === "untitled" ? null : `post-${index + 1}`,
			folder: index % 50 === 0 ? depth[(index / 50) % 6] : null,
			locales: special === "locales" ? mixed : { ko: STATES[index % 4], ...(index % 4 === 0 ? { en: "draft" } : {}) },
			fields: () => ({
				title:
					special === "long"
						? longTitle
						: special === "untitled"
							? ""
							: `${POST_TITLES[index % POST_TITLES.length]} ${index + 1}`,
				tags: [tags[index % tags.length]],
				author: people[index % people.length],
			}),
		});
	}
	for (let index = 0; index < 500; index += 1) {
		seed.entry({
			collection: "posts",
			age: 2000 + index,
			trashed: index * 1.3,
			slug: `trashed-${index + 1}`,
			locales: { ko: "draft" },
			fields: () => ({ title: `버린 글 ${index + 1}` }),
		});
	}
	const longName = `${"아주-긴-파일-이름-".repeat(12)}final-final-v2.png`;
	seed.media(longName, "image/png", 48_200_000, 3);
	seed.media("raw-footage-4k.mov", "video/quicktime", 4_812_000_000, 5);
	for (let index = 0; index < 60; index += 1)
		seed.media(`photo-${index + 1}.jpg`, "image/jpeg", 300_000 + index * 997, 10 + index);
	seed.key(
		"openai-compatible-self-hosted-inference-gateway-for-the-editorial-team",
		"길게 이름 붙인 서비스의 키",
		"9xQ2",
		10,
	);
	for (let index = 1; index < 30; index += 1) {
		seed.key(
			["openai", "anthropic", "google", "openrouter"][index % 4],
			`키 ${index}`,
			String(1000 + index),
			20 + index,
			index % 9 === 0,
		);
	}
}

/** 시나리오 한 벌의 새 상태. */
export function seedState(scenario: Scenario): FixtureState {
	const seed = new Seed(scenario === "extreme" ? EXTREME_LOCALES : DEFAULT_LOCALES, scenario !== "errors:unauthorized");
	if (scenario === "extreme") seedExtreme(seed);
	else if (scenario !== "empty") seedDefault(seed);
	return seed.state;
}
