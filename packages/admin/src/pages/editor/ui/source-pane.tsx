import { DocumentCanvas, SourceDiff, SourceMargin, type SourceMarginProps, sourceStateLabel } from "@monti-cms/ui";
import { type CSSProperties, Fragment, useMemo, useState } from "react";
import type { Doc, Entry, TranslationStatus } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { TITLE_ALIGN_KEY } from "../model/row-align.ts";
import { insertAfter } from "../model/source-copy.ts";
import { diffWords } from "../model/text-diff.ts";
import { type SourceUnit, sourceUnits } from "../model/translation-model.ts";
import { BodyEditor } from "./body-editor.tsx";
import type { SourceMark } from "./engine/source-decorations.ts";
import { PlainSource, SourceChange, SourceLoadError } from "./source-content.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { useSourceHover } from "./use-source-hover.ts";
import { type UnitBox, type UnitFace, useUnitBoxes } from "./use-unit-boxes.ts";

// 원문 칸: 번역 편집기와 같은 도화지(`DocumentCanvas`)와 본문 렌더러(`BodyEditor readOnly`)로 원문 전체를 그리고, 서버가 준
// 원문 블록마다 왼쪽 여백에 상태 · 단추(`SourceMargin`)를 블록 첫 줄에 맞춰 세운다. 블록의 흐림 · 강조 면은 본문 렌더러가 그린다.

type Actions = Pick<SourceMarginProps, "onLink" | "onExclude" | "onConfirm" | "onReset" | "onCopy">;

const EMPTY_DOC: Doc = { blocks: [] };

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

/** 원문 블록이 보일 상태: 발행본 보기(읽기 전용)에서는 바뀐 원문도 `미확인`으로 보인다. */
function unitMark(unit: SourceUnit, t: EditorTranslation): SourceMark {
	const target = unit.link ?? t.pendingTargetOf(unit.id);
	return {
		state: t.readOnly && unit.status === "outdated" ? "unseen" : unit.status,
		excluded: unit.exclude === true,
		active: (target !== undefined && target === t.cursor?.id) || t.jump.highlightedId === unit.id,
		linking: t.linkingSourceId === unit.id,
	};
}

/**
 * 글 블록 뒤에 까는 강조 면: 커서가 있는 번역 블록과 이어진 원문은 옅은 면, 잇는 중은 고른 면과 1px `primary` 테두리.
 * 본문 렌더러 밖의 따로 선 면이라 블록 자리 · 크기와 칸의 스크롤 폭이 바뀌지 않는다. 제 상자가 있는 블록(코드 · 파일 · 그림 · 표 ·
 * 원문 그대로 블록)은 면 없이 제 상자가 바뀐다(`editor.css`).
 */
function SourceFace({ face, linking }: { face: UnitFace; linking: boolean }) {
	const look = linking ? "border border-primary bg-selected" : "bg-fill";
	return (
		<div
			aria-hidden="true"
			style={
				{
					"--face-y": `${face.top}px`,
					"--face-x": `${face.left}px`,
					"--face-w": `${face.width}px`,
					"--face-h": `${face.height}px`,
				} as CSSProperties
			}
			className={`pointer-events-none absolute start-(--face-x) top-(--face-y) -z-1 h-(--face-h) w-(--face-w) rounded-control ${look}`}
		/>
	);
}

interface SourceGutterRailProps {
	units: readonly SourceUnit[];
	marks: ReadonlyMap<string, SourceMark>;
	boxes: ReadonlyMap<string, UnitBox>;
	hoveredId: string | null;
	t: EditorTranslation;
	/** 원문 블록마다, 원문을 새로 넣을 때 그 뒤에 넣을 번역 블록. */
	after: ReadonlyMap<string, string | undefined>;
}

/**
 * 본문 왼쪽 여백의 상태 · 단추 줄. 자리를 잰 블록마다 그 첫 줄 높이에 선다(86px 칸, 글과 사이 10px까지 가리킬 수 있다).
 * 강조할 글 블록에는 뒤에 강조 면을 깐다.
 */
function SourceGutterRail({ units, marks, boxes, hoveredId, t, after }: SourceGutterRailProps) {
	const labels = useMessages().editor.translation.block;
	return units.map((unit) => {
		const box = boxes.get(unit.id);
		const mark = marks.get(unit.id);
		if (!box || !mark) return null;
		const card = t.jump.cardOf(unit.id);
		const outdated = unit.status === "outdated";
		// 본문에 이어진 번역 블록이 있으면 그 블록을 원문으로 덮어쓴다.
		const linked = unit.link !== undefined && t.draftBlockIds.has(unit.link);
		const shown = t.readOnly && outdated ? { ...labels, unseen: labels.outdated } : labels;
		return (
			<Fragment key={unit.id}>
				{box.face && (mark.active || mark.linking) ? (
					<SourceFace face={box.face} linking={Boolean(mark.linking)} />
				) : null}
				<fieldset
					ref={card.ref}
					aria-label={sourceStateLabel(mark.state, Boolean(unit.exclude), shown)}
					data-slot="source-block"
					data-source-id={unit.id}
					data-state={mark.state}
					data-active={mark.active || undefined}
					data-excluded={(mark.state === "seen" && unit.exclude) || undefined}
					style={{ "--source-y": `${box.top}px`, "--source-h": `${box.height}px` } as CSSProperties}
					className="absolute end-full top-(--source-y) m-0 flex h-(--source-h) w-21.5 items-center justify-end border-0 p-0 pe-2.5"
				>
					<SourceMargin
						state={mark.state}
						excluded={unit.exclude}
						linking={mark.linking}
						revealed={hoveredId === unit.id || t.jump.highlightedId === unit.id}
						anchor={box.el}
						open={card.open}
						onOpenChange={card.onOpenChange}
						diff={
							outdated && unit.seen_value ? <SourceChange before={unit.seen_value} after={unit.block} /> : undefined
						}
						labels={{ ...shown, copy: linked ? labels.overwrite : labels.copy }}
						{...(t.readOnly ? {} : blockActions(unit, t, after.get(unit.id)))}
					/>
				</fieldset>
			</Fragment>
		);
	});
}

/** 원문 제목과 그 왼쪽 여백. 제목은 필드라 연결이나 제외가 없고 `확인`만 있다. 제목 입력칸에 커서가 있으면 강조된다. */
function useSourceTitle(source: Entry, status: TranslationStatus, t: EditorTranslation, hoveredId: string | null) {
	const m = useMessages();
	const labels = m.editor.translation.block;
	const [titleEl, setTitleEl] = useState<HTMLHeadingElement | null>(null);
	const field = status.fields[t.titleKey];
	const title = String(source.fields[t.titleKey] ?? "");
	const card = t.jump.cardOf(t.titleKey);
	const outdated = field?.status === "outdated";
	const state = t.readOnly && outdated ? "unseen" : (field?.status ?? "unseen");
	const active = t.titleFocused || t.jump.highlightedId === t.titleKey;
	const shown = t.readOnly && outdated ? { ...labels, unseen: labels.outdated } : labels;
	const heading = (
		<h1
			ref={setTitleEl}
			data-align-key={TITLE_ALIGN_KEY}
			data-source-id={t.titleKey}
			data-source-state={state}
			data-source-active={active || undefined}
			className="ma-source-title relative isolate m-0 break-keep text-type-prose-h1"
		>
			{active ? (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute -inset-x-2.5 -inset-y-1.5 -z-1 rounded-control bg-fill"
				/>
			) : null}
			{title || m.list.untitled}
		</h1>
	);
	const gutter = (
		<fieldset
			ref={card.ref}
			aria-label={sourceStateLabel(state, false, shown)}
			data-slot="source-block"
			data-source-id={t.titleKey}
			data-state={state}
			data-active={active || undefined}
			className="m-0 h-full border-0 p-0"
		>
			<SourceMargin
				state={state}
				revealed={hoveredId === t.titleKey || t.jump.highlightedId === t.titleKey}
				anchor={titleEl}
				open={card.open}
				onOpenChange={card.onOpenChange}
				diff={outdated ? <SourceDiff parts={diffWords(String(field.seen_value ?? ""), title)} /> : undefined}
				labels={shown}
				onConfirm={t.readOnly || !field ? undefined : () => t.confirmField(t.titleKey)}
			/>
		</fieldset>
	);
	return { heading, gutter };
}

interface SourceDocumentProps {
	t: EditorTranslation;
	source: Entry;
	status: TranslationStatus;
	units: readonly SourceUnit[];
}

/** 확인 상태를 읽은 원문: 제목 · 본문과 블록마다의 여백 상태 · 단추. */
function SourceDocument({ t, source, status, units }: SourceDocumentProps) {
	const [root, setRoot] = useState<HTMLDivElement | null>(null);
	const [wrap, setWrap] = useState<HTMLDivElement | null>(null);
	const ids = useMemo(() => units.map((unit) => unit.id), [units]);
	const hoveredId = useSourceHover(root, ids);
	const boxes = useUnitBoxes(wrap, ids);
	const { heading, gutter } = useSourceTitle(source, status, t, hoveredId);
	// 커서가 움직일 때마다 새로 만들지 않게, 표시는 내용(`marksKey`)이 바뀔 때만 새로 만든다.
	const marksKey = JSON.stringify(units.map((unit) => [unit.id, unitMark(unit, t)]));
	const sourceMarks = useMemo(() => new Map<string, SourceMark>(JSON.parse(marksKey)), [marksKey]);
	// 원문을 새로 넣을 자리: 앞선 원문 블록 가운데 본문에 번역 블록이 있는 가장 가까운 것의 뒤.
	const after = insertAfter(units, (unit) => {
		const target = unit.link ?? t.pendingTargetOf(unit.id);
		return target !== undefined && t.draftBlockIds.has(target) ? target : undefined;
	});
	return (
		<div ref={setRoot}>
			<DocumentCanvas title={heading} titleGutter={gutter}>
				{/* 강조 면(`-z-1`)이 본문 글 뒤, 이 칸 바탕 위에 서도록 따로 쌓는다. */}
				<div ref={setWrap} className="relative isolate">
					<BodyEditor doc={source.body ?? EMPTY_DOC} readOnly sourceMarks={sourceMarks} />
					<SourceGutterRail units={units} marks={sourceMarks} boxes={boxes} hoveredId={hoveredId} t={t} after={after} />
				</div>
			</DocumentCanvas>
		</div>
	);
}

/** 원문 칸: 제목과, 서버가 준 차례의 원문 블록들. 읽지 못하면 여기서만 알리고 번역은 계속 쓸 수 있다. */
export function SourcePane({ translation: t }: { translation: EditorTranslation }) {
	const m = useMessages();
	const { source, status } = t;
	const units = useMemo(() => sourceUnits(source?.body, status?.blocks ?? []), [source?.body, status]);
	if (t.failed) {
		if (!source) {
			return (
				<div className="px-6 py-12">
					<SourceLoadError onRetry={t.retry} />
				</div>
			);
		}
		return (
			<PlainSource
				banner={<SourceLoadError onRetry={t.retry} />}
				title={String(source.fields[t.titleKey] ?? "") || m.list.untitled}
				body={source.body}
			/>
		);
	}
	if (!source || !status) {
		return <output className="py-12 text-center text-ink-soft text-type-body">{m.list.loading}</output>;
	}
	return <SourceDocument t={t} source={source} status={status} units={units} />;
}
