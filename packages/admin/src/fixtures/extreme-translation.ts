import type { Block, Entry } from "../data/types.ts";
import type { EntryCopy, TranslationSeen } from "./builders.ts";

/** 컨테이너를 풀어 말단 블록을 읽는 순서로 모은다. */
function leaves(blocks: readonly Block[]): Block[] {
	return blocks.flatMap((block) => (block.children ? leaves(block.children) : [block]));
}

const text = (value: string) => ({ type: "text" as const, text: value });
const para = (id: string, value: string): Block => ({ id, type: "paragraph", content: [text(value)] });
const h2 = (id: string, value: string): Block => ({ id, type: "heading", attrs: { level: 2 }, content: [text(value)] });

/** `block`의 첫 텍스트 조각을 바꾼 이전 원문 복사본(`바뀜` diff 표시용). */
function changedCopy(block: Block, beforeText: string): Block {
	return { ...structuredClone(block), content: [text(beforeText)] };
}

/**
 * 극단 글(`posts[0]`)의 다국어 번역본과 확인 기록을 만든다.
 * 모든 `SourceBlock` 상태(`unseen` · `seen` · `active` · `excluded` · `changed` · `missing`)와
 * 모든 `FieldSource` 상태(`unseen` · `outdated` · `seen`)가 한 화면에 함께 나타난다.
 */
export function extremeTranslationData(post: Entry): {
	translations: Record<string, Record<string, Partial<EntryCopy>>>;
	translationSeen: Record<string, Record<string, TranslationSeen>>;
} {
	const units = leaves(post.body?.blocks ?? []);
	const [bH2, bUrlPara, , bTableHead, bTable, , , , , bCheck0, bCheck1, bCheck2, , bCheck4, , bCode] = units;
	const enBody: Block[] = [
		h2(
			"en-h2",
			"A deliberately long level-2 heading to test wrapping across both panes when sidebar and settings are open",
		),
		para(
			"en-p1",
			"A paragraph containing a very long unbreakable URL https://example.dev/a-very-long-path-without-any-break/ and footnote references.",
		),
		para("en-orphan", "This English paragraph belonged to a source block that was later deleted."),
		para("en-table-head", "Six-column table"),
		...(bTable ? [{ ...structuredClone(bTable), id: "en-table" }] : []),
		para("en-c0", "Short task"),
		para("en-c2", "WithoutAnySpacesLongUnbreakableEnglishTranslationTokenForChecklistTesting"),
		para("en-c4", "Completed task"),
	];

	const blockSeen: TranslationSeen["blocks"] = {};
	if (bH2) blockSeen[bH2.id] = { link: "en-h2", seen_value: structuredClone(bH2) };
	if (bUrlPara) {
		blockSeen[bUrlPara.id] = {
			link: "en-p1",
			seen_value: changedCopy(bUrlPara, "문장 가운데 짧은 주소 https://example.dev 가 들어 있던 예전 문단입니다."),
		};
	}
	// 원문에서 삭제된 블록(`ko-removed-old`)에 연결돼 있던 영어 문단(`en-orphan`)에 오른쪽 `원문 삭제` 알림이 뜬다.
	blockSeen["ko-removed-old"] = {
		link: "en-orphan",
		seen_value: para("ko-removed-old", "예전 원문에 있었지만 지금은 삭제된 문단입니다."),
	};
	if (bTableHead) blockSeen[bTableHead.id] = { link: "en-table-head", seen_value: structuredClone(bTableHead) };
	if (bTable) blockSeen[bTable.id] = { link: "en-table", seen_value: structuredClone(bTable) };
	if (bCheck0) blockSeen[bCheck0.id] = { link: "en-c0", seen_value: structuredClone(bCheck0) };
	if (bCheck2) {
		blockSeen[bCheck2.id] = {
			link: "en-c2",
			seen_value: changedCopy(bCheck2, "OldUnbreakableChecklistItemBeforeSourceUpdate"),
		};
	}
	if (bCheck4) blockSeen[bCheck4.id] = { link: "en-c4", seen_value: structuredClone(bCheck4) };
	if (bCode) blockSeen[bCode.id] = { exclude: true, seen_value: structuredClone(bCode) };
	// `bCheck1`과 파일·이미지·각주는 기록을 비워 `unseen`으로 남긴다.
	void bCheck1;

	const enSeen: TranslationSeen = {
		fields: {
			title: "예전 아주 긴 제목 — 원문이 바뀌기 전의 글 제목입니다",
			summary: "원문이 바뀌기 전에 확인했던 예전 요약입니다. 바뀐 부분만 비교해서 보여 줍니다.",
			cover: "00000003-0000-4000-8000-000000000002",
			tags: Array.isArray(post.fields.tags) ? post.fields.tags.slice(0, 2) : [],
			pinned: false,
		},
		blocks: blockSeen,
	};

	const jaSeen: TranslationSeen = {
		fields: { title: "古いタイトル", summary: "古い要約" },
		blocks: Object.fromEntries(
			units.slice(0, 4).map((unit) => [unit.id, { exclude: true as const, seen_value: changedCopy(unit, "古い原文") }]),
		),
	};

	const translations: Record<string, Record<string, Partial<EntryCopy>>> = {
		[post.id]: {
			en: {
				slug: "a-very-long-english-translation-slug-for-extreme-testing",
				fields: {
					...structuredClone(post.fields),
					title: "Very long English translated title to stress-test topbar, source pane, and settings panel layout",
					summary: "Translated English summary showing how FieldSource diff and long values wrap inside the panel.",
				},
				body: { blocks: enBody },
			},
			ja: {
				slug: "extreme-ja-post",
				fields: { ...structuredClone(post.fields), title: "極端なデータの日本語翻訳タイトル" },
				body: { blocks: [para("ja-1", "日本語の最初の段落です。")] },
			},
		},
	};

	return {
		translations,
		translationSeen: { [post.id]: { en: enSeen, ja: jaSeen } },
	};
}
