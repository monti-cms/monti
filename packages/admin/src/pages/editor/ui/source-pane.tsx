import { SourceBlock, type SourceBlockProps, SourceDiff } from "@monti-cms/ui";
import { useMemo } from "react";
import type { Block, Entry, TranslationStatus } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";
import { listMarkers, readableDoc } from "../model/source-doc.ts";
import { diffWords } from "../model/text-diff.ts";
import { blocksById, type SourceUnit, sourceUnits } from "../model/translation-model.ts";
import { PlainSource, SourceChange, SourceContent, SourceLoadError, SourceTitle } from "./source-content.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";

type Actions = Pick<SourceBlockProps, "onLink" | "linkTarget" | "onExclude" | "onConfirm" | "onReset">;

/** 블록 상태마다 할 수 있는 일. 이을 번역 블록이 없으면 `연결` · `다시 연결`이 꺼진다. */
function blockActions({ id, status, reason, link }: SourceUnit, t: EditorTranslation): Actions {
	const record = (value: Parameters<EditorTranslation["confirmBlock"]>[1]) => () => t.confirmBlock(id, value);
	const linking = {
		onLink: t.cursor ? record({ link: t.cursor.id }) : undefined,
		linkTarget: t.cursor?.preview || undefined,
		onExclude: record({ exclude: true }),
	};
	if (status === "unseen") return linking;
	if (status === "seen") return { onReset: record(null) };
	if (reason === "missing") return linking;
	return { onConfirm: record(link === undefined ? { exclude: true } : { link }) };
}

interface SourceUnitBlockProps {
	unit: SourceUnit;
	content: Block;
	/** 목록 항목이면 글 앞에 설 점 · 번호 · 체크 표시. */
	marker: string | undefined;
	t: EditorTranslation;
}

function SourceUnitBlock({ unit, content, marker, t }: SourceUnitBlockProps) {
	const labels = useMessages().editor.translation.block;
	const { open, onOpenChange, ref } = t.jump.cardOf(unit.id);
	const outdated = unit.status === "outdated";
	// 발행본 보기에서는 카드를 여는 단추도 없다. 상태 이름만 남긴다.
	const state = t.readOnly && outdated ? "unseen" : unit.status;
	return (
		<SourceBlock
			ref={ref}
			state={state}
			excluded={unit.exclude}
			reason={unit.reason}
			active={unit.link !== undefined && unit.link === t.cursor?.id}
			open={open}
			onOpenChange={onOpenChange}
			diff={outdated && unit.seen_value ? <SourceChange before={unit.seen_value} after={unit.block} /> : undefined}
			labels={t.readOnly && outdated ? { ...labels, unseen: labels.outdated } : labels}
			{...(t.readOnly ? {} : blockActions(unit, t))}
		>
			{marker === undefined ? (
				<SourceContent block={content} />
			) : (
				<div className="flex gap-2">
					<span className="flex-none text-ink-soft tabular-nums">{marker}</span>
					<div className="min-w-0 flex-1">
						<SourceContent block={content} />
					</div>
				</div>
			)}
		</SourceBlock>
	);
}

/** 원문 제목. 제목은 필드라 연결이나 제외가 없고 `확인`만 있다. */
function SourceTitleBlock({ source, status, t }: { source: Entry; status: TranslationStatus; t: EditorTranslation }) {
	const m = useMessages();
	const labels = m.editor.translation.block;
	const field = status.fields[t.titleKey];
	const title = String(source.fields[t.titleKey] ?? "");
	const { open, onOpenChange, ref } = t.jump.cardOf(t.titleKey);
	const outdated = field?.status === "outdated";
	return (
		<SourceBlock
			ref={ref}
			state={t.readOnly && outdated ? "unseen" : (field?.status ?? "unseen")}
			open={open}
			onOpenChange={onOpenChange}
			diff={outdated ? <SourceDiff parts={diffWords(String(field.seen_value ?? ""), title)} /> : undefined}
			labels={t.readOnly && outdated ? { ...labels, unseen: labels.outdated } : labels}
			onConfirm={t.readOnly || !field ? undefined : () => t.confirmField(t.titleKey)}
		>
			<SourceTitle>{title || m.list.untitled}</SourceTitle>
		</SourceBlock>
	);
}

/** 원문 칸: 제목과, 서버가 준 차례의 원문 블록들. 읽지 못하면 여기서만 알리고 번역은 계속 쓸 수 있다. */
export function SourcePane({ translation: t }: { translation: EditorTranslation }) {
	const m = useMessages();
	const { source, status, draftBlockIds } = t;
	const body = source?.body;
	const units = useMemo(() => sourceUnits(body, status?.blocks ?? [], draftBlockIds), [body, status, draftBlockIds]);
	const contents = useMemo(() => blocksById(body ? readableDoc(body).blocks : []), [body]);
	const markers = useMemo(() => listMarkers(body?.blocks ?? []), [body]);
	if (t.failed) {
		return (
			<>
				<SourceLoadError onRetry={t.retry} />
				{source ? (
					<PlainSource title={String(source.fields[t.titleKey] ?? "") || m.list.untitled} body={source.body} />
				) : null}
			</>
		);
	}
	if (!source || !status) {
		return <output className="py-8 text-center text-ink-soft text-type-body">{m.list.loading}</output>;
	}
	return (
		<>
			<div data-align-key={TITLE_ALIGN_KEY}>
				<SourceTitleBlock source={source} status={status} t={t} />
			</div>
			{units.map((unit) => (
				<div key={unit.id} data-align-key={unit.id}>
					<SourceUnitBlock
						unit={unit}
						content={contents.get(unit.id) ?? unit.block}
						marker={markers.get(unit.id)}
						t={t}
					/>
				</div>
			))}
		</>
	);
}
