import { FieldSource } from "@monti-cms/ui";
import type { Field } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMediaLibrary, useMediaNames } from "../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaIdsInValue, type SourceValueWords } from "../model/source-value.ts";
import { buildRichFieldSource } from "./field-source-views.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";

interface FieldSourceNoteProps {
	translation: EditorTranslation;
	fieldKey: string;
	/** 칸 이름. `요약 확인`처럼 단추와 카드 헤더에 붙는다. */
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
	const { items: mediaItems } = useMediaLibrary();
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
	const rich = buildRichFieldSource({
		field,
		state,
		before,
		value,
		words,
		mediaItems,
		diffLabels: { before: t.before, after: t.after },
	});
	return (
		<FieldSource
			state={state}
			name={name}
			labels={{ ...t.field, changedTitle: t.block.changedTitle, close: t.block.close }}
			diff={rich.diff}
			detail={rich.detail}
			onConfirm={onConfirm}
		>
			{rich.preview}
		</FieldSource>
	);
}
