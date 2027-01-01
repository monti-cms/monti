import { DocEditor } from "@monti-cms/admin";
import { BlockBox, Button, EmptyState, Icon, ItemLink, MontiMotion, Skeleton, Textarea } from "@monti-cms/ui";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import type { InboxLink } from "../../types.ts";
import { type PieceKind, pieceKindOf } from "../model/piece.ts";
import { codeOf, ensureUploadFolder, type InboxDetail } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import type { ItemSession, ItemState } from "./item-session.ts";
import { safeUrl, siteOf } from "./item-text.ts";

// 상세 창의 본문 구역. 모은 목적에 따라 먼저 보이는 것이 다르다: 링크는 출처 카드, 이미지는 그림, 메모는 제목.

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

/** 링크 조각이 가리키는 원문. 어디를 눌러도 원문이 새 탭으로 열린다. 그림이 없거나 불러오지 못하면 글만 남는다. */
function LinkHero({ link }: { link: InboxLink }) {
	const { m } = useInboxUi();
	const [broken, setBroken] = useState(false);
	const source = safeUrl(link.url);
	const image = safeUrl(link.image);
	const site = siteOf(link);
	const heading = link.title || site;
	return (
		<BlockBox surface="fill" pointable={source !== undefined}>
			{image && !broken ? (
				<img
					src={image}
					alt=""
					draggable={false}
					onError={() => setBroken(true)}
					className="block h-48 w-full object-cover"
				/>
			) : null}
			<div className="flex min-w-0 flex-col gap-1 px-4 py-3">
				<span className="flex min-w-0 items-center gap-1 text-ink-soft text-type-caption">
					<span className="truncate">{site}</span>
					{source ? <Icon icon={ArrowUpRight} size="sm" soft /> : null}
				</span>
				<span className="line-clamp-2 break-words text-ink text-type-heading">{heading}</span>
				{link.description ? (
					<span className="line-clamp-3 break-words text-ink-soft text-type-menu">{link.description}</span>
				) : null}
			</div>
			{source ? (
				<ItemLink
					fit="cover"
					href={source}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={`${m.openSource}: ${heading}`}
				/>
			) : null}
		</BlockBox>
	);
}

function TitleField({
	kind,
	title,
	disabled,
	onChange,
}: {
	kind: PieceKind;
	title: string;
	disabled: boolean;
	onChange: (title: string) => void;
}) {
	const { m } = useInboxUi();
	return (
		<Textarea
			// 그림 아래에서는 그림보다 앞서 보이지 않게 한 단계 작게 적는다.
			variant={kind === "image" ? "heading" : "page-title"}
			rows={1}
			disabled={disabled}
			aria-label={m.titleField}
			placeholder={m.titleField}
			value={title}
			onChange={(event) => onChange(event.target.value.replaceAll("\n", " "))}
		/>
	);
}

export interface DetailContentProps {
	/** 편집을 시작할 때의 조각. 고치는 동안 그림을 지우거나 넣어도 칸의 차례는 바뀌지 않는다. */
	opened: InboxDetail;
	state: ItemState;
	session: ItemSession;
	busy: boolean;
}

export function DetailContent({ opened, state: { draft }, session, busy }: DetailContentProps) {
	const { api, mediaFolder } = useInboxUi();
	const kind = pieceKindOf(opened);
	const title = (
		<TitleField kind={kind} title={draft.title} disabled={busy} onChange={(next) => session.change({ title: next })} />
	);
	return (
		<div className="flex w-full flex-col gap-3">
			{opened.link ? <LinkHero link={opened.link} /> : null}
			{kind === "image" ? null : title}
			<DocEditor
				compact
				doc={draft.body ?? EMPTY_BODY}
				readOnly={busy}
				onChange={(body) => session.change({ body })}
				uploadFolderId={() => ensureUploadFolder(api, mediaFolder)}
			/>
			{kind === "image" ? title : null}
		</div>
	);
}
