import type {
	Block,
	CoreEntry as Entry,
	Field,
	CoreFolder as Folder,
	CoreMediaDetail as MediaDetail,
	Schema,
	CoreTemplate as Template,
	CoreTrashItem as TrashItem,
} from "../data/types.ts";
import {
	before,
	entry,
	type Fixtures,
	folder,
	idOf,
	key,
	media,
	POST_TITLES,
	STATES,
	schemaOf,
	tagEntries,
	tagId,
} from "./builders.ts";
import { extremeDoc, shortDoc } from "./docs.ts";
import { extremeTranslationData } from "./extreme-translation.ts";

// 화면의 한계를 밀어 보는 데모 데이터(`?scenario=extreme`): 개수 · 길이 · 글자 종류 · 빈 값.

const EXTREME_LOCALES = [
	...["ko", "en", "ja", "zh-Hans", "zh-Hant", "de", "fr", "es", "it"],
	...["pt-BR", "ru", "ar", "hi", "th", "vi", "id", "tr", "pl"],
];

/** 폴더 · 태그 · 글의 이름으로 돌려 쓰는 말: 짧은 것, 긴 것, 띄어쓰기 없는 것, 다른 글자, 이모지. */
const NAMES = [
	"공지",
	"분기마다 한 번씩 정리하는 제품 소식과 업데이트 모음",
	"A",
	"InternationalizationAndLocalizationGuidelines",
	"デザインシステム",
	"🎉 이벤트",
	"المقالات",
	"사용자 인터뷰 기록(2026년 상반기 · 외부 공개 전 검토가 필요한 것만)",
	"release-notes",
	"рецензии",
	"👩‍💻👨‍👩‍👧‍👦",
	"회고",
];
const nameAt = (index: number) =>
	index < NAMES.length ? NAMES[index] : `${NAMES[index % NAMES.length]} ${Math.floor(index / NAMES.length) + 1}`;

/** 어디서든 잘리거나 꺾이는 200자 이름. */
const longName = (kind: string) => `가장 긴 ${kind} 이름은 어디까지 보이나 `.repeat(12).slice(0, 200);

/** 태그 250개: 한 번에 읽는 200개보다 많아, 오래된 50개는 정렬하지 않은 조회의 첫 쪽에 들지 않는다. */
const TAG_NAMES = Array.from({ length: 250 }, (_, index) => nameAt(index));
const OLDEST_TAG = tagId(TAG_NAMES.length - 1, TAG_NAMES.length);
/** 휴지통으로 간 태그. 글 하나가 아직 가리킨다. */
const TRASHED_TAG = entry({
	n: 2001 + TAG_NAMES.length,
	collection: "tags",
	age: 60,
	slug: "trashed-tag",
	locales: { ko: "published" },
	fields: { name: "휴지통으로 간 태그" },
});
const FOLDER_COUNT = 100;
const FOLDER_DEPTH = 6;
/** 여섯 단계 다음의 이 차례 폴더(글 · 미디어 하나씩)는 이름이 200자다. 맨 위에 있다. */
const LONG_FOLDER = 13;
/** 글 80편이 든 폴더: 그 안에서도 쪽이 넘어간다. */
const FULL_FOLDER = idOf(2, FOLDER_DEPTH + 1);

/** 글 폴더 100개: 앞의 6개는 한 줄로 이어진 여섯 단계, 나머지는 맨 위에 두고 다섯에 하나는 바로 앞 폴더에 넣는다. */
function extremeFolders(): Folder[] {
	const chain = Array.from({ length: FOLDER_DEPTH }, (_, index) => {
		const name = `${index + 1}단계 폴더 이름이 꽤 길어서 사이드바에서 줄을 바꿉니다`;
		return folder(index + 1, "posts", name, index === 0 ? null : idOf(2, index));
	});
	const others = Array.from({ length: FOLDER_COUNT - FOLDER_DEPTH }, (_, index) => {
		const n = FOLDER_DEPTH + index + 1;
		const name = index === LONG_FOLDER ? longName("글 폴더") : nameAt(index);
		return folder(n, "posts", name, index % 5 === 4 ? idOf(2, n - 1) : null);
	});
	return [...chain, ...others];
}

/**
 * 미디어 폴더 20개: 끝의 둘은 첫 폴더 안에, 나머지는 맨 위에 둔다. 미디어 선반과 피커가 폴더를 접고 들어가는 모습을 본다.
 * 번호는 글 폴더 다음(101부터).
 */
const MEDIA_FOLDER_COUNT = 20;
const mediaFolderId = (index: number) => idOf(2, FOLDER_COUNT + index + 1);
const extremeMediaFolders = (): Folder[] =>
	Array.from({ length: MEDIA_FOLDER_COUNT }, (_, index) => {
		const name = index === LONG_FOLDER ? longName("미디어 폴더") : nameAt(index);
		return folder(FOLDER_COUNT + index + 1, "media", name, index >= MEDIA_FOLDER_COUNT - 2 ? mediaFolderId(0) : null);
	});
/** 사진 열둘은 첫 폴더와 그 안의 두 폴더에 넷씩 넣는다. */
const photoFolder = (index: number) =>
	index < 12 ? mediaFolderId([0, MEDIA_FOLDER_COUNT - 2, MEDIA_FOLDER_COUNT - 1][index % 3]) : null;

/** `posts` · `tags`에 더하는 컬렉션의 이름과 글 수. 본문이 없는 것도 섞는다. */
const COLLECTIONS: readonly { label: string; count: number; body?: boolean }[] = [
	{ label: "시리즈", count: 12 },
	{ label: "필자", count: 48 },
	{ label: "고객 사례와 도입 후기 인터뷰 모음(외부 공개용)", count: 31, body: true },
	{ label: "FAQ", count: 120, body: true },
	{ label: "InternationalizationGlossaryEntries", count: 7 },
	{ label: "이벤트", count: 1, body: true },
	{ label: "채용 공고", count: 0, body: true },
	{ label: "お知らせ", count: 5, body: true },
	{ label: "제품", count: 26 },
	{ label: "제품 업데이트 노트 · 변경 기록 · 알려진 문제", count: 64, body: true },
	{ label: "🎧 팟캐스트", count: 18, body: true },
	{ label: "الأخبار", count: 3, body: true },
	{ label: "뉴스레터", count: 52, body: true },
	{ label: "A/B", count: 2 },
];

/** `posts`에 더하는 필드: 긴 선택지 · 참거짓 · 날짜. */
const CATEGORIES = ["공지", "분기마다 한 번씩 모아서 보내는 제품 소식과 변경 사항 안내(외부 공개용)", "Q&A"];
const POST_FIELDS: Record<string, Field> = {
	category: { type: "select", label: "분류", options: CATEGORIES },
	pinned: { type: "boolean", label: "상단 고정" },
	event_at: { type: "date", label: "행사 일시" },
};

const collectionKey = (index: number) => `extra_${index + 1}`;

function extremeSchema(): Schema {
	const schema = schemaOf(EXTREME_LOCALES);
	Object.assign(schema.collections.posts.fields, POST_FIELDS);
	for (const [index, { label, body }] of COLLECTIONS.entries()) {
		schema.collections[collectionKey(index)] = body
			? { label, body, fields: { title: { type: "text", label: "제목", required: true } } }
			: { label, fields: { name: { type: "text", label: "이름", required: true } } };
	}
	return schema;
}

/** 더한 컬렉션들의 글(n 3001부터 컬렉션마다 1,000칸). */
function extraEntries(): Entry[] {
	return COLLECTIONS.flatMap(({ count, body }, collection) =>
		Array.from({ length: count }, (_, index) =>
			entry({
				n: 3001 + collection * 1000 + index,
				collection: collectionKey(collection),
				age: index * 5 + 2,
				locales: { ko: STATES[index % STATES.length] },
				fields: { [body ? "title" : "name"]: nameAt(index) },
			}),
		),
	);
}

const imageBlock = (id: string, mediaId: string): Block => ({ id, type: "image", attrs: { mediaId, alt: "" } });
const fileBlock = (id: string, mediaId: string): Block => ({ id, type: "file", attrs: { mediaId } });

/** 템플릿 30개: 스물넷은 `posts`, 여섯은 본문이 있는 더한 컬렉션. 앞의 둘은 첫 파일 그림을, 다음 셋은 둘째 파일(영상)을 쓴다. */
function extremeTemplates(): Template[] {
	const others = COLLECTIONS.flatMap(({ body }, index) => (body ? [collectionKey(index)] : []));
	return Array.from({ length: 30 }, (_, index) => {
		const { blocks } = shortDoc(nameAt(index));
		if (index < 2) blocks.push(imageBlock(`template-image-${index + 1}`, idOf(3, 1)));
		else if (index < 5) blocks.push(fileBlock(`template-file-${index + 1}`, idOf(3, 2)));
		return {
			id: idOf(5, index + 1),
			collection: index < 24 ? "posts" : others[index % others.length],
			name: index === 5 ? longName("템플릿") : nameAt(index),
			content: { blocks },
			created_at: before(500 + index),
			updated_at: before(100 + index),
		};
	});
}

/** 파일의 쓰는 곳: 글의 대표 이미지(`cover`)와 본문(`body`), 템플릿의 본문(`content`). 경로는 core가 적는 모양이다. */
function linkUses([first, second, ...rest]: MediaDetail[], posts: readonly Entry[]): void {
	const use = (source_kind: "entry" | "template", source_id: string, field_path: string) => ({
		source_kind,
		source_id,
		field_path,
	});
	first.uses.push(
		...posts.filter((post) => post.fields.cover === first.id).map((post) => use("entry", post.id, "cover")),
		use("entry", posts[0].id, "body"),
		...[1, 2].map((n) => use("template", idOf(5, n), "content")),
	);
	second.uses.push(...[3, 4, 5].map((n) => use("template", idOf(5, n), "content")));
	rest.at(-1)?.uses.push(use("entry", posts[0].id, "body"));
}

/** 글 1,000편의 자리: 첫 글은 여섯 단계 폴더, 80편은 한 폴더, 나머지는 쉰에 하나만 폴더에 든다. */
function postFolder(index: number): string | null {
	if (index === 0) return idOf(2, FOLDER_DEPTH);
	if (index > 100 && index <= 180) return FULL_FOLDER;
	return index % 50 === 0 ? idOf(2, ((index / 50) % FOLDER_DEPTH) + 1) : null;
}

/** 글의 태그: 첫 글은 열넷, 다섯째 글은 가장 오래된 태그와 휴지통으로 간 태그, 나머지는 하나다. */
function postTags(index: number): string[] {
	if (index === 0) return Array.from({ length: 14 }, (_, at) => tagId(at, TAG_NAMES.length));
	if (index === 4) return [OLDEST_TAG, TRASHED_TAG.id];
	return [tagId(index, TAG_NAMES.length)];
}

/** 글의 언어: 첫 글은 6개 언어(나머지 12개는 추가 후보), 셋째 글은 18개 모두, 백에 하나는 원문이 영어, 넷에 하나는 영어 초안도 있다. */
function postLocales(index: number): Entry["locales"] {
	const state = STATES[index % 4];
	if (index === 0) return { ko: state, en: "changed", ja: "draft", "pt-BR": "draft", de: "published", ar: "published" };
	if (index === 2) return Object.fromEntries(EXTREME_LOCALES.map((locale, at) => [locale, STATES[at % 4]]));
	if (index % 100 === 7) return { en: state };
	return { ko: state, ...(index % 4 === 0 ? { en: "draft" as const } : {}) };
}

function extremeTrashItem(index: number, longFile: string): TrashItem {
	const id = idOf(7, index + 1);
	const trashed_at = before(index * 1.3);
	if (index % 3 === 0) {
		return {
			kind: "entry",
			id,
			scope: index % 2 === 0 ? "posts" : "tags",
			name: index % 10 === 0 ? null : `trashed-${index + 1}`,
			trashed_at,
		};
	}
	if (index % 3 === 1) {
		return {
			kind: "folder",
			id,
			scope: index % 2 === 0 ? "posts" : "media",
			name: index === 1 ? longName("휴지통 폴더") : `trashed-${index + 1}`,
			trashed_at,
		};
	}
	const isImage = index % 6 === 2;
	return {
		kind: "media",
		id,
		scope: "media",
		name: index === 2 ? longFile : isImage ? `trashed-${index + 1}.jpg` : `trashed-${index + 1}.pdf`,
		mime_type: index === 2 ? "image/png" : isImage ? "image/jpeg" : "application/pdf",
		url: `/fixture-media/${isImage ? `picture-${(index % 4) + 1}.svg` : "file.svg"}`,
		trashed_at,
	};
}

/**
 * 극단 사례(plan §3.4): 언어 18개, 컬렉션 16개, 태그 250개, 글 폴더 100개(깊이 6) · 미디어 폴더 20개(깊이 2), 글 1,000개(한 폴더에
 * 80개), 템플릿 30개, 큰 · 긴 이름 미디어, 키 30개, 휴지통 500개. 글 폴더 · 미디어 폴더 · 템플릿 하나씩은 이름이 200자다.
 * 맨 앞 글은 200자 제목 · 120자 슬러그 · 여섯 단계 폴더 · 태그 14개 · 긴 요약 · 긴 본문을 다 갖고, 둘째 글은 제목도 슬러그도 없다.
 * 다섯째 글은 첫 쪽 조회에 들지 않는 태그와 휴지통에 있는 태그를 가리킨다.
 */
export function extremeFixtures(): Fixtures {
	const longTitle = "아주 긴 제목 ".repeat(40).slice(0, 200);
	const longSlug = "averyveryverylongslugwithoutanyspacesorhyphens".repeat(3).slice(0, 120);
	const summary = "목록과 글 설정에서 어떻게 잘리고 꺾이는지 보려고 길게 적은 요약입니다. ".repeat(8).slice(0, 300);
	const body = extremeDoc({ image: idOf(3, 1), file: idOf(3, 63) });
	const posts = Array.from({ length: 1000 }, (_, index) =>
		entry({
			n: index + 1,
			collection: "posts",
			age: index * 0.7 + 1,
			slug: index === 0 ? longSlug : index === 1 ? null : `post-${index + 1}`,
			folder: postFolder(index),
			locales: postLocales(index),
			fields: {
				title: index === 0 ? longTitle : index === 1 ? "" : `${POST_TITLES[index % POST_TITLES.length]} ${index + 1}`,
				tags: postTags(index),
				category: CATEGORIES[(index + 1) % CATEGORIES.length],
				pinned: index % 10 === 0,
				event_at: before(index * 24).toISOString(),
				...(index < 16 ? { cover: idOf(3, 1) } : {}),
				...(index === 0 ? { summary } : {}),
			},
			body: index === 0 ? body : undefined,
		}),
	);
	const longFile = `${"아주-긴-파일-이름-".repeat(12)}final-final-v2.png`;
	const extremeMedia = [
		media(1, longFile, "image/png", 48_200_000, 3),
		media(2, "raw-footage-4k.mov", "video/quicktime", 4_812_000_000, 5),
		...Array.from({ length: 60 }, (_, index) =>
			media(index + 3, `photo-${index + 1}.jpg`, "image/jpeg", 300_000 + index * 997, 10 + index, photoFolder(index)),
		),
		media(63, `${"분기-보고서-최종본-".repeat(12)}진짜-최종.pdf`, "application/pdf", 12_400_000, 80),
	];
	linkUses(extremeMedia, posts);
	const { translations, translationSeen } = extremeTranslationData(posts[0]);
	return {
		siteName: "아주 긴 이름의 사이트라서 사이드바 머리에서 잘리는 Monti 블로그",
		dev: true,
		storage: true,
		siteRules: { voice: "아주 긴 규칙입니다. ".repeat(30), localeInUrl: "always" },
		admin: { id: idOf(9, 1), email: "a-very-long-administrator-address@example-company-domain.dev" },
		schema: extremeSchema(),
		entries: [...posts, ...tagEntries(TAG_NAMES, "en"), ...extraEntries()],
		folders: [...extremeFolders(), ...extremeMediaFolders()],
		media: extremeMedia,
		trash: [
			{
				kind: "entry",
				id: TRASHED_TAG.id,
				scope: TRASHED_TAG.collection,
				name: String(TRASHED_TAG.fields.name),
				trashed_at: before(0),
			},
			...Array.from({ length: 499 }, (_, index) => extremeTrashItem(index, longFile)),
		],
		trashedMedia: [],
		trashedEntries: [TRASHED_TAG],
		trashedFolders: [],
		publishedSnapshots: {},
		translations,
		translationSeen,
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
		templates: extremeTemplates(),
	};
}
