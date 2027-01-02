import { useCallback, useEffect, useState } from "react";
import type { Collection } from "../../../data/types.ts";
import type { ConditionalFieldValue } from "../../../entities/field/model/field-value.ts";
import { errorMessage } from "../../../shared/i18n/i18n.tsx";
import type { Messages, PublishCopy } from "../../../shared/i18n/ko.ts";
import type { EditorDraft } from "../model/editor-model.ts";
import type { SessionNotice } from "../model/editor-session.ts";

export interface EditorToast {
	id: number;
	message: string;
	tone: "neutral" | "danger";
}

/** 누락된 필드 경로(`slug`, `title`, `source.url`)를 사람이 읽을 라벨로 바꾼다. */
function labelForMissing(collection: Collection, draft: EditorDraft, path: string, slugLabel: string): string {
	if (path === "slug") return slugLabel;
	const [head, sub] = path.split(".");
	const top = head ? collection.fields[head] : undefined;
	if (!sub) return top?.label ?? path;
	if (top?.type === "conditional") {
		const chosen = draft.fields[head] as ConditionalFieldValue | undefined;
		const subField = chosen ? top.options[chosen.option]?.fields[sub] : undefined;
		return subField?.label ?? sub;
	}
	return path;
}

/** 세션의 알림을 토스트 말로 바꾼다. */
export function noticeText(
	m: Messages,
	copy: PublishCopy,
	notice: SessionNotice,
	collection: Collection,
	draft: EditorDraft,
): Omit<EditorToast, "id"> {
	switch (notice.kind) {
		case "published":
			return { message: copy.published, tone: "neutral" };
		case "unpublished":
			return { message: copy.unpublished, tone: "neutral" };
		case "publishStale":
			return { message: copy.publishStale, tone: "danger" };
		case "unpublishStale":
			return { message: copy.unpublishStale, tone: "danger" };
		case "reverted":
			return { message: copy.reverted, tone: "neutral" };
		case "duplicated":
			return { message: copy.duplicated, tone: "neutral" };
		case "resolved":
			return { message: m.editor.conflict.resolved, tone: "neutral" };
		case "slugTaken":
			return { message: m.editor.validationSlugDuplicate, tone: "danger" };
		case "uploadWait":
			return { message: m.editor.upload.wait, tone: "danger" };
		case "missing": {
			const labels = (notice.keys ?? []).map((key) => labelForMissing(collection, draft, key, m.editor.panel.slug));
			return { message: copy.missing(labels.join(", ")), tone: "danger" };
		}
		case "error":
			return { message: errorMessage(m, notice.error), tone: "danger" };
	}
}

/** 편집기의 토스트. 글을 바꿔도(복제본 열기) 남도록 세션 바깥의 화면이 든다. */
export function useEditorToast() {
	const [toast, setToast] = useState<EditorToast | null>(null);
	useEffect(() => {
		if (!toast) return;
		const timer = setTimeout(() => setToast(null), toast.tone === "danger" ? 6000 : 3500);
		return () => clearTimeout(timer);
	}, [toast]);
	const pushToast = useCallback((next: Omit<EditorToast, "id">) => {
		setToast({ id: Date.now() + Math.random(), ...next });
	}, []);
	return { toast, pushToast };
}
