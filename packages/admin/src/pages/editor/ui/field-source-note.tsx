import { FieldSource, SourceDiff } from "@monti-cms/ui";
import type { Field } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMediaNames } from "../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaIdsInValue, type SourceValueWords, sourceValueText } from "../model/source-value.ts";
import { diffWords } from "../model/text-diff.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";

interface FieldSourceNoteProps {
	translation: EditorTranslation;
	fieldKey: string;
	/** 칸 이름. `요약 확인`처럼 단추 이름에 붙는다. */
	name: string;
}

/** 글 설정 칸 아래의 원문 값. 아직 확인하지 않았거나 확인한 뒤 원문이 바뀐 칸에만 선다. */
export function FieldSourceNote({ translation, fieldKey, name }: FieldSourceNoteProps) {
	const field = translation.fields[fieldKey];
	const { source, readOnly } = translation;
	const found = translation.status?.fields[fieldKey];
	if (!field || !source || readOnly || !found || found.status === "seen") return null;
	return (
		<FieldSourceValue
			translation={translation}
			field={field}
			state={found.status}
			name={name}
			before={found.seen_value}
			value={source.fields[fieldKey]}
			onConfirm={() => translation.confirmField(fieldKey)}
		/>
	);
}

function FieldSourceValue({
	translation,
	field,
	state,
	name,
	before,
	value,
	onConfirm,
}: {
	translation: EditorTranslation;
	field: Field;
	state: "unseen" | "outdated";
	name: string;
	before: unknown;
	value: unknown;
	onConfirm: () => void;
}) {
	const m = useMessages();
	const { translation: t } = m.editor;
	const mediaNames = useMediaNames([...mediaIdsInValue(field, value), ...mediaIdsInValue(field, before)]);
	const entries = Object.values(translation.relationsByCollection).flat();
	const words: SourceValueWords = {
		yes: m.list.booleanYes,
		no: m.list.booleanNo,
		empty: t.emptyValue,
		missingEntry: t.missingEntry,
		missingMedia: m.media.missing,
		date: t.dateTime,
		entryTitles: new Map(entries.map((entry) => [entry.id, titleOf(entry) || m.list.untitled])),
		mediaNames,
	};
	const now = sourceValueText(field, value, words);
	const prev = state === "outdated" ? sourceValueText(field, before, words) : "";
	const diffParts =
		field.type === "text"
			? diffWords(prev, now)
			: prev === now
				? [{ text: now }]
				: [{ text: prev, change: "removed" as const }, { text: " " }, { text: now, change: "added" as const }];
	return (
		<FieldSource
			state={state}
			name={name}
			labels={{ ...t.field, changedTitle: t.block.changedTitle, close: t.block.close }}
			diff={state === "outdated" ? <SourceDiff parts={diffParts} /> : undefined}
			onConfirm={onConfirm}
		>
			{now}
		</FieldSource>
	);
}
