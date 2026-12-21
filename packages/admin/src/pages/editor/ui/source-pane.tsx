import {
	Checkbox,
	FootnoteItem,
	SourceBlock,
	type SourceBlockAlign,
	type SourceBlockProps,
	SourceDiff,
} from "@monti-cms/ui";
import { useMemo } from "react";
import type { Block, Entry, TranslationStatus } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";
import { insertAfter, sourceRows } from "../model/source-copy.ts";
import { type BlockPresentation, blockPresentations, groupRuns, readableDoc } from "../model/source-doc.ts";
import { diffWords } from "../model/text-diff.ts";
import { blocksById, type SourceUnit, sourceUnits } from "../model/translation-model.ts";
import { PlainSource, SourceChange, SourceContent, SourceLoadError, SourceTitle } from "./source-content.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";

type Actions = Pick<SourceBlockProps, "onLink" | "onExclude" | "onConfirm" | "onReset" | "onCopy">;

/** 블록 종류별 왼쪽 거터 버튼 세로 정렬 기준(첫 줄 · 카드 헤더 중앙). */
function alignOf(block: Block): SourceBlockAlign {
	if (block.type === "heading") {
		const level = Number(block.attrs?.level ?? 2);
		if (level === 1) return "h1";
		if (level === 2) return "h2";
		if (level === 3) return "h3";
	}
	if (block.type === "footnote") return "h3";
	if (block.type === "codeBlock" || block.type === "table" || block.type === "file" || block.type === "image") {
		return "card";
	}
	return "body";
}

/**
 * 블록 상태마다 할 수 있는 일. 미확인 원문은 클릭 연결 모드를 켜거나 번역 안 함으로 기록한다. 어느 상태든 원문을 번역 본문에 그대로
 * 넣을 수 있다(`afterBlockId`는 새로 넣을 자리).
 */
function blockActions(unit: SourceUnit, t: EditorTranslation, afterBlockId: string | undefined): Actions {
	const { id, status, link } = unit;
	const record = (value: Parameters<EditorTranslation["confirmBlock"]>[1]) => () => t.confirmBlock(id, value);
	const onCopy = () => t.copyBlock(unit, afterBlockId);
	if (status === "unseen") {
		return {
			onLink: () => t.toggleLinking(id),
			onExclude: record({ exclude: true }),
			onCopy,
		};
	}
	if (status === "seen") return { onReset: record(null), onCopy };
	return { onConfirm: record(link === undefined ? { exclude: true } : { link }), onCopy };
}

interface SourceUnitBlockProps {
	unit: SourceUnit;
	/** 같은 목록 · 인용의 잇따른 블록이라 촘촘히 붙는지. */
	dense: boolean;
	content: Block;
	presentation: BlockPresentation | undefined;
	t: EditorTranslation;
	/** 원문을 새로 넣을 때 그 뒤에 넣을 번역 블록. */
	afterBlockId: string | undefined;
}

function PresentedBlock({ content, presentation }: { content: Block; presentation: BlockPresentation | undefined }) {
	const m = useMessages().editor;
	if (presentation?.footnote) {
		return (
			<ol className="m-0 list-none p-0">
				<FootnoteItem number={presentation.footnote.number} readOnly>
					{presentation.footnote.number === undefined ? (
						<span className="block select-none text-ink-soft text-type-caption">{m.footnote.unused}</span>
					) : null}
					<SourceContent block={content} prose={false} />
				</FootnoteItem>
			</ol>
		);
	}
	const inner = (() => {
		const { marker } = presentation ?? {};
		if (!marker) return <SourceContent block={content} />;
		if (marker.kind === "check") {
			return (
				<div className="flex items-start gap-1">
					<div className="flex h-7 w-6 flex-none select-none items-center justify-center">
						<Checkbox checked={marker.checked} disabled aria-hidden="true" />
					</div>
					<div className="min-w-0 flex-1">
						<SourceContent block={content} />
					</div>
				</div>
			);
		}
		// 글머리 표시는 편집기 목록과 같은 `list-style: disc`로 그려 크기 · 자리가 같다. 글은 24px 안에서 시작하고 색은 글과 같다.
		if (marker.kind === "bullet") {
			return (
				<ul className="m-0 list-disc p-0 ps-6">
					<li className="ma-source-marker">
						<SourceContent block={content} />
					</li>
				</ul>
			);
		}
		// 번호는 원문의 실제 번호라 글자로 그리고, 편집기 목록처럼 24px 자리의 끝에 붙는다.
		return (
			<div className="flex">
				<span className="ma-source-marker w-6 flex-none select-none pe-1.5 text-end tabular-nums">{marker.text}</span>
				<div className="min-w-0 flex-1">
					<SourceContent block={content} />
				</div>
			</div>
		);
	})();
	return presentation?.inQuote ? <div className="border-line border-s-2 ps-4 text-ink-soft">{inner}</div> : inner;
}

function SourceUnitBlock({ unit, dense, content, presentation, t, afterBlockId }: SourceUnitBlockProps) {
	const m = useMessages().editor;
	const labels = m.translation.block;
	const { open, onOpenChange, ref } = t.jump.cardOf(unit.id);
	const outdated = unit.status === "outdated";
	const state = t.readOnly && outdated ? "unseen" : unit.status;
	const linking = t.linkingSourceId === unit.id;
	const target = unit.link ?? t.pendingTargetOf(unit.id);
	// 본문에 이어진 번역 블록이 있으면 그 블록을 원문으로 덮어쓴다.
	const linked = unit.link !== undefined && t.draftBlockIds.has(unit.link);
	const shown = t.readOnly && outdated ? { ...labels, unseen: labels.outdated } : labels;
	return (
		<>
			{presentation?.footnote?.first ? (
				// 선은 원문 블록의 글 칸(거터 76px + 사이 12px 뒤, 안쪽 여백 10px 안)과 같은 폭으로 그어 각주 글과 왼쪽 끝이 맞는다.
				<div className="mt-4 ps-22">
					<div className="mx-2.5 border-line border-t pt-4" />
				</div>
			) : null}
			<SourceBlock
				ref={ref}
				state={state}
				align={alignOf(unit.block)}
				dense={dense}
				excluded={unit.exclude}
				linking={linking}
				active={(target !== undefined && target === t.cursor?.id) || t.jump.highlightedId === unit.id}
				open={open}
				onOpenChange={onOpenChange}
				diff={outdated && unit.seen_value ? <SourceChange before={unit.seen_value} after={unit.block} /> : undefined}
				labels={{ ...shown, copy: linked ? labels.overwrite : labels.copy }}
				{...(t.readOnly ? {} : blockActions(unit, t, afterBlockId))}
			>
				<PresentedBlock content={content} presentation={presentation} />
			</SourceBlock>
		</>
	);
}

/** 원문 제목. 제목은 필드라 연결이나 제외가 없고 `확인`만 있다. 제목 입력칸에 커서가 있으면 강조된다. */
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
			align="title"
			active={t.titleFocused || t.jump.highlightedId === t.titleKey}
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
	const { source, status } = t;
	const body = source?.body;
	const units = useMemo(() => sourceUnits(body, status?.blocks ?? []), [body, status]);
	const contents = useMemo(() => blocksById(body ? readableDoc(body).blocks : []), [body]);
	const presentations = useMemo(() => blockPresentations(body), [body]);
	const runs = useMemo(() => groupRuns(sourceRows(body, units), presentations), [body, units, presentations]);
	// 원문을 새로 넣을 자리: 앞선 원문 블록 가운데 본문에 번역 블록이 있는 가장 가까운 것의 뒤.
	const after = insertAfter(units, (unit) => {
		const target = unit.link ?? t.pendingTargetOf(unit.id);
		return target !== undefined && t.draftBlockIds.has(target) ? target : undefined;
	});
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
			{runs.map(({ key, group, items }) => {
				const blocks = items.map((row) =>
					"divider" in row ? (
						// 구분선은 옮길 글이 없어 상태 · 단추 없이 원문 글 칸에 선다.
						<div key={row.id} className="ps-22">
							<div className="mx-2.5">
								<SourceContent block={row.divider} />
							</div>
						</div>
					) : (
						<div key={row.id} data-align-key={row.id}>
							<SourceUnitBlock
								unit={row.unit}
								dense={group !== undefined}
								content={contents.get(row.id) ?? row.unit.block}
								presentation={presentations.get(row.id)}
								t={t}
								afterBlockId={after.get(row.id)}
							/>
						</div>
					),
				);
				if (!group) return blocks;
				// 편집기처럼 목록 항목은 4px(촘촘한 블록 위아래 2px씩), 인용 안 문단은 16px(+ 사이 12px) 간격으로 붙는다.
				return (
					<div key={key} className={group.kind === "quote" ? "flex flex-col gap-3" : "flex flex-col"}>
						{blocks}
					</div>
				);
			})}
		</>
	);
}
