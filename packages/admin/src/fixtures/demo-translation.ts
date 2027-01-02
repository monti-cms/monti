import type { CoreEntry as Entry } from "../data/types.ts";
import type { Fixtures, TranslationSeen } from "./builders.ts";
import { changedCopy, para } from "./docs.ts";

/** 원문의 필드와 본문 블록을 모두 지금 모습 그대로 확인한 기록. 블록은 차례대로 `links`의 번역 블록과 잇는다. */
function confirmed(post: Entry, links: readonly string[]): TranslationSeen {
	const blocks = (post.body?.blocks ?? []).map((block, index) => [
		block.id,
		{ link: links[index], seen_value: structuredClone(block) },
	]);
	return { fields: structuredClone(post.fields), blocks: Object.fromEntries(blocks) };
}

/** `post`를 확인한 뒤 원문의 요약과 첫 문단이 바뀐 기록: `원문 바뀜`이 뜨고 `확인할 일`에 두 건이 선다. */
function outdatedSince(post: Entry, seen: TranslationSeen): TranslationSeen {
	const [first] = post.body?.blocks ?? [];
	if (!first) return seen;
	const before = { ...seen.blocks[first.id], seen_value: changedCopy(first, "초안에 대해 적은 글입니다.") };
	return {
		fields: { ...seen.fields, summary: "초안에 대한 짧은 요약" },
		blocks: { ...seen.blocks, [first.id]: before },
	};
}

/**
 * 기본 데모의 영어 번역 두 편. `clean`(각주 달기)은 지금의 원문을 모두 확인했고,
 * `outdated`(초안과 발행본)는 발행한 뒤 원문이 바뀌었다.
 */
export function demoTranslationData({ clean, outdated }: { clean: Entry; outdated: Entry }) {
	const footnotes = {
		slug: "adding-footnotes",
		fields: { ...structuredClone(clean.fields), title: "Adding footnotes" },
		body: {
			blocks: [
				para("en-notes-1", "This post is about adding footnotes."),
				para("en-notes-2", "The second paragraph has words in bold."),
			],
		},
	};
	const drafts = {
		slug: "drafts-and-published-versions",
		fields: {
			...structuredClone(outdated.fields),
			title: "Drafts and published versions",
			summary: "A short summary of drafts",
		},
		body: {
			blocks: [
				para("en-drafts-1", "This post is about drafts."),
				para("en-drafts-2", "The second paragraph has words in bold."),
			],
		},
	};
	return {
		translations: { [clean.id]: { en: footnotes }, [outdated.id]: { en: drafts } },
		translationSeen: {
			[clean.id]: { en: confirmed(clean, ["en-notes-1", "en-notes-2"]) },
			[outdated.id]: { en: outdatedSince(outdated, confirmed(outdated, ["en-drafts-1", "en-drafts-2"])) },
		},
		publishedSnapshots: {
			[`${outdated.id}:en`]: {
				...structuredClone(drafts),
				published_at: outdated.published_at ?? outdated.created_at,
				updated_at: outdated.published_updated_at ?? outdated.updated_at,
			},
		},
	} satisfies Pick<Fixtures, "translations" | "translationSeen" | "publishedSnapshots">;
}
