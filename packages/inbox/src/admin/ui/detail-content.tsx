import { DocEditor } from "@monti-cms/admin";
import { Button, EmptyState, MontiMotion, Skeleton, Textarea } from "@monti-cms/ui";
import { codeOf, ensureUploadFolder, type InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { SourceStrip } from "./link-strip.tsx";

// 상세 창의 본문 구역. 어떤 조각이든 제목 · 본문 차례이고, 링크가 있으면 원문을 그 아래에 붙인다.

const EMPTY_BODY = { blocks: [] };

/** 읽지 못한 조각: 사라졌으면 닫기만, 아니면 다시 읽기. */
export function LoadFailure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
	const { m } = useInboxUi();
	const missing = codeOf(error) === "NOT_FOUND";
	return (
		<div role="alert" className="flex flex-1 items-center justify-center">
			<EmptyState
				illustration={<MontiMotion state={missing ? "empty" : "problem"} size="lg" />}
				title={missing ? m.missing : m.detailError}
				action={missing ? undefined : <Button onClick={onRetry}>{m.retry}</Button>}
			/>
		</div>
	);
}

export function ContentSkeleton() {
	const { m } = useInboxUi();
	return (
		<div role="status" aria-label={m.loading} className="flex flex-col gap-4">
			<Skeleton corner="control" height="control" motion="delayed" />
			<Skeleton height="line" motion="delayed" />
		</div>
	);
}

export interface DetailContentProps {
	/** 편집을 시작할 때의 조각. */
	opened: InboxDetail;
	state: ItemState;
	session: ItemSession;
	busy: boolean;
}

export function DetailContent({ opened, state: { draft }, session, busy }: DetailContentProps) {
	const { api, m, mediaFolder } = useInboxUi();
	return (
		<div className="flex w-full flex-col gap-3">
			<Textarea
				variant="page-title"
				rows={1}
				disabled={busy}
				aria-label={m.titleField}
				placeholder={m.titleField}
				value={draft.title}
				onChange={(event) => session.change({ title: event.target.value.replaceAll("\n", " ") })}
			/>
			<DocEditor
				compact
				doc={draft.body ?? EMPTY_BODY}
				readOnly={busy}
				onChange={(body) => session.change({ body })}
				uploadFolderId={() => ensureUploadFolder(api, mediaFolder)}
			/>
			{opened.link ? <SourceStrip link={opened.link} /> : null}
		</div>
	);
}
