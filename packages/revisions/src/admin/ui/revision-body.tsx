import { type AdminPluginApi, ReadingDoc, type ReadingDocProps } from "@monti-cms/admin";
import type { Block, Doc } from "@monti-cms/core";
import { SourceDiffMark } from "@monti-cms/ui";
import { useQueries } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useMessages } from "./language.tsx";
import { CHANGE_BLOCK, CHANGE_MARK, type Change } from "./merge-docs.ts";

interface ChangeProps {
	attrs: { change?: Change };
	children?: ReactNode;
}

/** 글 속에서 달라진 조각. */
function ChangeMark({ attrs: { change = "added" }, children }: ChangeProps) {
	return <SourceDiffMark change={change}>{children}</SourceDiffMark>;
}

/** 통째로 더하거나 빠진 그림 · 표 · 코드. 글처럼 취소선을 그을 수 없어 위에 말로 적는다. */
function ChangeBlock({ attrs: { change = "added" }, children }: ChangeProps) {
	const m = useMessages();
	const removed = change === "removed";
	return (
		<div className="flex flex-col gap-1">
			<span className={removed ? "text-danger text-type-caption" : "text-ink text-type-caption"}>
				{removed ? m.removed : m.added}
			</span>
			<div className={removed ? "opacity-60" : undefined}>{children}</div>
		</div>
	);
}

const COMPONENTS = { [CHANGE_MARK]: ChangeMark, [CHANGE_BLOCK]: ChangeBlock } as ReadingDocProps["components"];

type MediaFile = NonNullable<ReadingDocProps["media"]>[number];

/** 본문이 쓰는 파일 id들. */
function mediaIdsOf(blocks: readonly Block[]): string[] {
	return blocks.flatMap(({ attrs = {}, children = [] }) => [
		...[attrs.mediaId, ...(Array.isArray(attrs.mediaIds) ? attrs.mediaIds : [])].filter((id) => typeof id === "string"),
		...mediaIdsOf(children),
	]);
}

/** 본문의 파일들. 그사이 지운 파일은 빠지고, 그 자리에는 대체 글만 남는다. */
function useBodyMedia(api: AdminPluginApi, doc: Doc): MediaFile[] {
	const ids = [...new Set(mediaIdsOf(doc.blocks))];
	return useQueries({
		queries: ids.map((id) => ({
			queryKey: ["media", "detail", id],
			queryFn: () => api.resource<{ get(input: { id: string }): Promise<MediaFile> }>("media").get({ id }),
		})),
		combine: (results) => results.flatMap(({ data }) => data ?? []),
	});
}

/** 이력의 본문. 관리자의 읽기 본문과 같은 글 모양이다. */
export function RevisionBody({ api, doc }: { api: AdminPluginApi; doc: Doc }) {
	const m = useMessages();
	const media = useBodyMedia(api, doc);
	return <ReadingDoc doc={doc} media={media} idPrefix="revision-" backLabel={m.backToText} components={COMPONENTS} />;
}
