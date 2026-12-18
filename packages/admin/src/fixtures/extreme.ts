import type { Entry, Folder, Schema } from "../data/types.ts";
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
import { extremeDoc } from "./docs.ts";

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

const TAG_NAMES = Array.from({ length: 64 }, (_, index) => nameAt(index));
const FOLDER_COUNT = 100;
const FOLDER_DEPTH = 6;

/** 글 폴더 100개: 앞의 6개는 한 줄로 이어진 여섯 단계, 나머지는 맨 위에 두고 다섯에 하나는 바로 앞 폴더에 넣는다. */
function extremeFolders(): Folder[] {
	const chain = Array.from({ length: FOLDER_DEPTH }, (_, index) => {
		const name = `${index + 1}단계 폴더 이름이 꽤 길어서 사이드바에서 줄을 바꿉니다`;
		return folder(index + 1, "posts", name, index === 0 ? null : idOf(2, index));
	});
	const others = Array.from({ length: FOLDER_COUNT - FOLDER_DEPTH }, (_, index) => {
		const n = FOLDER_DEPTH + index + 1;
		return folder(n, "posts", nameAt(index), index % 5 === 4 ? idOf(2, n - 1) : null);
	});
	return [...chain, ...others];
}

/** 미디어 폴더 20개(모두 맨 위): 미디어 선반과 피커가 폴더를 접는 모습을 본다. 번호는 글 폴더 다음(101부터). */
const MEDIA_FOLDER_COUNT = 20;
const extremeMediaFolders = (): Folder[] =>
	Array.from({ length: MEDIA_FOLDER_COUNT }, (_, index) => folder(FOLDER_COUNT + index + 1, "media", nameAt(index)));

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

const collectionKey = (index: number) => `extra_${index + 1}`;

function extremeSchema(): Schema {
	const schema = schemaOf(EXTREME_LOCALES);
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

/**
 * 극단 사례(plan §3.4): 언어 18개, 컬렉션 16개, 태그 64개, 글 폴더 100개(깊이 6) · 미디어 폴더 20개, 글 1,000개, 큰 · 긴 이름 미디어, 키 30개, 휴지통 500개.
 * 맨 앞 글은 200자 제목 · 120자 슬러그 · 여섯 단계 폴더 · 태그 14개 · 긴 요약 · 긴 본문을 다 갖고, 둘째 글은 제목도 슬러그도 없다.
 */
export function extremeFixtures(): Fixtures {
	const longTitle = "아주 긴 제목 ".repeat(40).slice(0, 200);
	const longSlug = "averyveryverylongslugwithoutanyspacesorhyphens".repeat(3).slice(0, 120);
	const summary = "목록과 글 설정에서 어떻게 잘리고 꺾이는지 보려고 길게 적은 요약입니다. ".repeat(8).slice(0, 300);
	const body = extremeDoc({ image: idOf(3, 1), file: idOf(3, 63) });
	const mixed = Object.fromEntries(EXTREME_LOCALES.map((locale, index) => [locale, STATES[index % 4]]));
	const posts = Array.from({ length: 1000 }, (_, index) =>
		entry({
			n: index + 1,
			collection: "posts",
			age: index * 0.7 + 1,
			slug: index === 0 ? longSlug : index === 1 ? null : `post-${index + 1}`,
			folder:
				index === 0 ? idOf(2, FOLDER_DEPTH) : index % 50 === 0 ? idOf(2, ((index / 50) % FOLDER_DEPTH) + 1) : null,
			locales: index === 2 ? mixed : { ko: STATES[index % 4], ...(index % 4 === 0 ? { en: "draft" } : {}) },
			fields: {
				title: index === 0 ? longTitle : index === 1 ? "" : `${POST_TITLES[index % POST_TITLES.length]} ${index + 1}`,
				tags:
					index === 0
						? Array.from({ length: 14 }, (_tag, at) => tagId(at, TAG_NAMES.length))
						: [tagId(index, TAG_NAMES.length)],
				...(index === 0 ? { cover: idOf(3, 1), summary } : {}),
			},
			body: index === 0 ? body : undefined,
		}),
	);
	const longName = `${"아주-긴-파일-이름-".repeat(12)}final-final-v2.png`;
	const extremeMedia = [
		media(1, longName, "image/png", 48_200_000, 3),
		media(2, "raw-footage-4k.mov", "video/quicktime", 4_812_000_000, 5),
		...Array.from({ length: 60 }, (_, index) =>
			media(index + 3, `photo-${index + 1}.jpg`, "image/jpeg", 300_000 + index * 997, 10 + index),
		),
		media(63, `${"분기-보고서-최종본-".repeat(12)}진짜-최종.pdf`, "application/pdf", 12_400_000, 80),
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
	extremeMedia.at(-1)?.uses.push({
		source_kind: "entry",
		source_id: posts[0].id,
		field_path: `body[${body.blocks.findIndex((block) => block.type === "file")}]`,
	});
	for (let i = 0; i < 3; i++) {
		extremeMedia[1].uses.push({ source_kind: "entry", source_id: posts[i].id, field_path: "body[1]" });
	}
	return {
		siteName: "아주 긴 이름의 사이트라서 사이드바 머리에서 잘리는 Monti 블로그",
		siteRules: { voice: "아주 긴 규칙입니다. ".repeat(30), localeInUrl: "always" },
		admin: { id: idOf(9, 1), email: "a-very-long-administrator-address@example-company-domain.dev" },
		schema: extremeSchema(),
		entries: [...posts, ...tagEntries(TAG_NAMES, "en"), ...extraEntries()],
		folders: [...extremeFolders(), ...extremeMediaFolders()],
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
