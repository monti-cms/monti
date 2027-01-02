import type { BlockDefinition } from "@monti-cms/core";
import type { QueryClient } from "@tanstack/react-query";
import type { Entry } from "../../../data/types.ts";
import { entryQueries } from "../../../entities/entry/api/queries.ts";
import { type AdminClient, AdminClientError } from "../../../shared/api/client.ts";
import { type OmittedMedia, omitUnavailableMedia } from "../model/translation-media.ts";
import { buildTranslationSkeleton, type TranslationSkeleton } from "../model/translation-skeleton.ts";
import { singleEntry } from "./editor-session-tasks.ts";
import { setPendingLinks } from "./pending-links.ts";

// 새 번역에 원문 골격을 깐다: 옮길 글이 없는 블록은 그대로 베껴 바로 잇고, 글 블록은 비워 두고 저장 뒤에 잇도록 쌍을 남긴다.

interface StartInput {
	client: AdminClient;
	queryClient: QueryClient;
	/** 방금 만든 빈 번역. */
	entry: Entry;
	/** 이미 읽어 둔 원문 작업본. 원문 언어 글이 아니면 쓰지 않고 다시 읽는다. */
	source?: Entry;
	/** 사이트가 등록한 맞춤 블록 정의. */
	blocks?: readonly BlockDefinition[];
}

async function sourceOf({ client, entry, source }: StartInput): Promise<Entry> {
	if (source && source.id === entry.id && source.locale === source.source_locale) return source;
	return client.entries.get({ id: entry.id, draft: true });
}

/** 원문 골격을 저장하고, 서버가 안전하게 제외할 미디어를 정확히 알려 준 경우에만 한 번 더 저장한다. */
async function saveSkeleton({ client, entry, blocks }: StartInput, body: NonNullable<Entry["body"]>) {
	const skeleton = buildTranslationSkeleton(body, { blocks });
	const { id, locale, version: expected_version } = entry;
	const save = async (candidate: TranslationSkeleton, omitted: OmittedMedia[] = []) => {
		const saved = await client.entries.update({ id, locale, body: candidate.doc, expected_version });
		return { skeleton: candidate, saved: singleEntry(saved, entry), omitted };
	};
	try {
		return await save(skeleton);
	} catch (error) {
		if (!(error instanceof AdminClientError && error.code === "BAD_REQUEST")) throw error;
		const retry = omitUnavailableMedia(body, skeleton, error.details, blocks);
		if (retry === undefined) throw error;
		return save(retry.skeleton, retry.omitted);
	}
}

/** 여는 번역과, 골격을 깔다 실패했으면 그 오류. 실패해도 번역은 이미 있으므로 저장된 데까지 연다. */
interface Started {
	entry: Entry;
	failure?: unknown;
	omitted?: OmittedMedia[];
}

/** 옮길 글이 없는 블록을 바로 잇고, 그 확인 상태를 캐시에 넣는다. */
async function linkNow({ client, queryClient, entry }: StartInput, links: [string, string][]): Promise<void> {
	if (links.length === 0) return;
	const { id, locale } = entry;
	const blocks = Object.fromEntries(links.map(([sourceId, link]) => [sourceId, { link }]));
	const status = await client.translationStatus.update({ id, locale, blocks });
	queryClient.setQueryData(entryQueries.translationStatus(client, id, locale).queryKey, status);
}

/**
 * 본문이 있는 새 번역에 원문 골격을 깔고 열 번역을 돌려준다. 편집 화면은 돌려준 번역을 캐시에 넣은 뒤에야 열리므로, 비워 둔 쌍과 확인
 * 상태가 골격과 함께 준비된 채로 연다. 원문 본문이 비었으면 그대로 돌려준다.
 */
export async function startFromSource(input: StartInput): Promise<Started> {
	const { entry } = input;
	try {
		const body = (await sourceOf(input)).body;
		if (!body || body.blocks.length === 0) return { entry };
		const { skeleton, saved, omitted } = await saveSkeleton(input, body);
		setPendingLinks(entry.id, entry.locale, skeleton.pendingLinks);
		const linked = await linkNow({ ...input, entry: saved }, skeleton.immediateLinks).then(
			() => ({ entry: saved, omitted }),
			(failure: unknown) => ({ entry: saved, failure, omitted }),
		);
		return linked;
	} catch (failure) {
		return { entry, failure };
	}
}
