import type { PublicationState } from "../data/types.ts";
import {
	before,
	entry,
	type Fixtures,
	folder,
	idOf,
	key,
	media,
	POST_TITLES,
	type PublishedSnapshot,
	STATES,
	schemaOf,
	tagEntries,
	tagId,
} from "./builders.ts";
import { demoTranslationData } from "./demo-translation.ts";
import { rebuiltDoc, richDoc, shortDoc } from "./docs.ts";
import { extremeFixtures } from "./extreme.ts";

export type { Fixtures };

/** 데모 데이터 한 벌(plan §3.4). 값의 타입은 모두 core에서 뽑은 것이다. */
export type Scenario = "default" | "extreme" | "empty";

const SCENARIOS: readonly Scenario[] = ["default", "extreme", "empty"];

const RULES: Fixtures["siteRules"] = {
	voice: "존댓말로, 짧은 문장으로 씁니다. 제품 이름은 영어 그대로 둡니다.",
	localeInUrl: "translated",
};

const DEFAULT_LOCALES = ["ko", "en", "ja", "de"];
const TAGS = ["안내", "소식", "리뷰", "기술", "디자인", "번역", "사진", "메모"];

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
				tags: [tagId(index, TAGS.length), tagId(index + 3, TAGS.length)],
			},
		});
	});
	for (const [index, file] of files.slice(0, 4).entries()) {
		file.uses.push({ source_kind: "entry", source_id: posts[index].id, field_path: "cover" });
	}
	files[10].uses.push({ source_kind: "entry", source_id: posts[0].id, field_path: "body" });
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
	const english = demoTranslationData({ clean: posts[15], outdated: posts[18] });
	const trashedBanner = media(901, "banner-wide.png", "image/png", 312_400, 170);
	return {
		siteName: "Monti 블로그",
		dev: true,
		storage: true,
		siteRules: RULES,
		admin: { id: idOf(9, 1), email: "admin@example.dev" },
		schema: schemaOf(DEFAULT_LOCALES),
		entries: [...posts, ...tagEntries(TAGS, "en")],
		folders,
		media: files,
		trash: [
			{ kind: "entry", id: idOf(1, 901), scope: "posts", name: "old-notice", trashed_at: before(30) },
			{ kind: "entry", id: idOf(1, 902), scope: "posts", name: null, trashed_at: before(100) },
			{
				kind: "media",
				id: trashedBanner.id,
				scope: "media",
				name: trashedBanner.filename,
				mime_type: trashedBanner.mime_type,
				url: trashedBanner.url,
				trashed_at: before(170),
			},
		],
		// 휴지통 줄의 원래 모습: 복원하면 돌아간다.
		trashedMedia: [trashedBanner],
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
		publishedSnapshots: { ...publishedSnapshots, ...english.publishedSnapshots },
		translations: english.translations,
		translationSeen: english.translationSeen,
		keys: [
			key(1, "openai", "작업용 OpenAI", "a1F9", 300),
			key(2, "anthropic", "Claude 기본", "Zq07", 200),
			key(3, "anthropic", "번역 전용", "8k2M", 30),
			key(5, "openai-compatible", "Kimi 작업용", "9f2A", 10, "https://api.moonshot.ai/v1"),
			// 키를 쓰던 플러그인을 뺀 뒤 남은 키.
			key(4, "resend", "예전 메일 키", "0000", 900),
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

function emptyFixtures(): Fixtures {
	return {
		siteName: "Monti 블로그",
		dev: true,
		storage: true,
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
		translationSeen: {},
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
