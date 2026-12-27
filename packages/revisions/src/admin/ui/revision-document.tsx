import { type AdminPluginApi, type AdminPluginContext, diffWords, representativeTextFieldKey } from "@monti-cms/admin";
import { Divider, DocumentCanvas, SourceDiff, SourceDiffMark, type SourceDiffPart } from "@monti-cms/ui";
import { type ReactNode, useMemo } from "react";
import { diffRevision, type FieldDiff, type RevisionSide } from "../model/diff.ts";
import { formatRevisionFieldValue } from "../model/format.ts";
import { formatTime, useLanguage, useMessages } from "./language.tsx";
import { mergeDocs } from "./merge-docs.ts";
import { RevisionBody } from "./revision-body.tsx";
import type { RevisionItem } from "./use-revision-list.ts";

export type RevisionViewMode = "changes" | "original";

const EMPTY = "—";

/** 지금 값에서 이력의 값으로 바뀌는 곳. 한쪽이 비었으면 남은 글만 통째로 표시한다. */
function changedParts(current: string, revision: string): readonly SourceDiffPart[] {
	if (current === EMPTY) return [{ text: revision, change: "added" }];
	if (revision === EMPTY) return [{ text: current, change: "removed" }];
	return diffWords(current, revision);
}

/** 제목 자리의 비교. 통째로 바뀌었으면 두 제목을 위아래로 둔다. */
function TitleChange({ parts }: { parts: readonly SourceDiffPart[] }) {
	const rewritten = !parts.some(({ change, text }) => !change && text.trim());
	let offset = 0;
	return parts.map(({ text, change }) => {
		const key = `${offset}-${change}`;
		offset += text.length;
		const piece = change ? <SourceDiffMark change={change}>{text}</SourceDiffMark> : text;
		return (
			<span key={key} className={rewritten ? "block" : undefined}>
				{piece}
			</span>
		);
	});
}

function FieldRow({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex flex-col gap-1">
			<dt className="font-semibold text-ink-soft text-type-caption">{label}</dt>
			<dd className="wrap-anywhere m-0 text-ink text-type-body">{children}</dd>
		</div>
	);
}

export interface RevisionDocumentProps {
	api: AdminPluginApi;
	context: AdminPluginContext;
	item: RevisionItem;
	revision: RevisionSide;
	mode: RevisionViewMode;
	/** 제목 위의 알림(복원할 수 없는 까닭). */
	banner?: ReactNode;
}

/** 이력 하나를 편집기와 같은 도화지에서 읽는다. `변경 표시`는 이 이력으로 복원하면 지금 작업본에서 달라질 곳을 보인다. */
export function RevisionDocument({ api, context, item, revision, mode, banner }: RevisionDocumentProps) {
	const m = useMessages();
	const language = useLanguage();
	const { draft = revision, collectionSchema } = context;
	const diff = useMemo(() => diffRevision({ draft, revision, collectionSchema }), [draft, revision, collectionSchema]);
	const comparing = mode === "changes";
	const body = useMemo(() => {
		if (!comparing) return revision.body;
		return diff.body.changed && revision.body ? mergeDocs(draft.body, revision.body) : (revision.body ?? draft.body);
	}, [comparing, diff, draft, revision]);

	const text = (value: unknown) => formatRevisionFieldValue(value, language);
	const titleKey = representativeTextFieldKey(collectionSchema?.fields) ?? "title";
	const title = diff.fields.find(({ key }) => key === titleKey);
	const slug: FieldDiff = { key: "slug", label: m.slug, ...diff.slug };
	const rows = [slug, ...diff.fields.filter((field) => field !== title)].filter((field) =>
		comparing ? field.changed : text(field.revision) !== EMPTY,
	);
	return (
		<DocumentCanvas
			banner={banner}
			meta={
				<>
					<span className="tabular-nums">v{item.version}</span>
					<span aria-hidden="true">·</span>
					<span className="tabular-nums">{formatTime(item.created_at, language)}</span>
					{comparing && !diff.hasChanges ? (
						<>
							<span aria-hidden="true">·</span>
							<span>{m.noChanges}</span>
						</>
					) : null}
				</>
			}
			title={
				<h1 className="wrap-anywhere m-0 break-keep text-ink text-type-prose-h1">
					{comparing && title?.changed ? (
						<TitleChange parts={changedParts(text(title.current), text(title.revision))} />
					) : (
						String(title?.revision ?? "") || m.untitled
					)}
				</h1>
			}
		>
			{rows.length > 0 ? (
				<>
					<dl className="m-0 flex flex-col gap-4">
						{rows.map(({ key, label, current, revision: past }) => (
							<FieldRow key={key} label={label}>
								{comparing ? <SourceDiff parts={changedParts(text(current), text(past))} /> : text(past)}
							</FieldRow>
						))}
					</dl>
					{body ? <Divider /> : null}
				</>
			) : null}
			{body ? <RevisionBody api={api} doc={body} /> : null}
		</DocumentCanvas>
	);
}
