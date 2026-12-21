import { ConfirmDialog } from "@monti-cms/ui";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { EditorTranslation } from "./use-editor-translation.ts";

/** 원문 언어로 바꾸기와 이 언어 지우기의 확인 창. 요청이 끝날 때까지 닫히지 않는다. */
export function TranslationDialogs({ translation }: { translation: EditorTranslation }) {
	const m = useMessages();
	const copy = usePublishCopy();
	const { translation: t } = m.editor;
	const { asking, onCancel, onConfirmSetSource, onConfirmRemove } = translation.locales.dialogs;
	const { entry } = translation;
	const locale = entry ? localeName(entry.locale, entry.locale) : "";
	const onOpenChange = (open: boolean) => {
		if (!open && !translation.actionPending) onCancel();
	};
	return (
		<>
			<ConfirmDialog
				open={asking === "setSource"}
				onOpenChange={onOpenChange}
				title={t.setSourceTitle(locale)}
				description={t.setSourceNote}
				confirmLabel={t.menu.setSource}
				cancelLabel={m.cancel}
				onConfirm={onConfirmSetSource}
			/>
			<ConfirmDialog
				open={asking === "remove"}
				onOpenChange={onOpenChange}
				title={t.removeTitle(locale)}
				description={copy.removeLocaleNote}
				confirmLabel={t.removeConfirm}
				cancelLabel={m.cancel}
				danger
				onConfirm={onConfirmRemove}
			/>
		</>
	);
}
