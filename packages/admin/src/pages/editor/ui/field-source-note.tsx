import { FieldSource } from "@monti-cms/ui";
import type { ReactNode } from "react";
import type { Field } from "../../../data/types.ts";
import { titleOf } from "../../../entities/entry/model/entry.ts";
import { useMediaLibrary, useMediaNames } from "../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { mediaIdsInValue, type SourceValueWords } from "../model/source-value.ts";
import { buildRichFieldSource } from "./field-source-views.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";

/**
 * 글 설정 칸 이름 옆의 원문 상태 단추(`바뀜` · `미확인`). 아직 확인하지 않았거나 확인한 뒤 원문이 바뀐 칸에만 서고,
 * 그 밖에는 요소가 아니라 `undefined`를 돌려줘 칸의 이름 줄에 빈 자리가 생기지 않게 한다.
 */
export function fieldSourceNote(translation: EditorTranslation, fieldKey: string, name: string): ReactNode {
	const field = translation.fields[fieldKey];
	const { source, readOnly } = translation;
	const found = translation.status?.fields[fieldKey];
	if (!field || !source || readOnly || !found || found.status === "seen") return undefined;
	return (
		<FieldSourceValue
			translation={translation}
			fieldKey={fieldKey}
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
	fieldKey,
	field,
	state,
	name,
	before,
	value,
	onConfirm,
}: {
	translation: EditorTranslation;
	fieldKey: string;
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
		entryTitles: new Map(
			entries.map((entry) => [entry.id, titleOf(entry, translation.schema).trim() || entry.slug || m.list.untitled]),
		),
		mediaNames,
	};
	const rich = buildRichFieldSource({
		field,
		state,
		before,
		value,
		words,
		mediaItems,
	});
	// 바로 가기로 이 칸에 오면 카드가 열리되 초점은 칸에 남는다. 단추로 여닫는 것도 같은 자리에서 기억한다.
	const { open, onOpenChange, initialFocus } = translation.jump.cardOf(fieldKey);
	return (
		<FieldSource
			open={open}
			onOpenChange={onOpenChange}
			initialFocus={initialFocus}
			state={state}
			name={name}
			labels={{ ...t.field, changedTitle: t.block.changedTitle, close: t.block.close }}
			diff={rich.diff}
			detail={rich.detail}
			onConfirm={onConfirm}
		/>
	);
}
