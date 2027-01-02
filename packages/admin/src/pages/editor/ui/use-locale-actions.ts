import { useState } from "react";
import type { Entry } from "../../../data/types.ts";
import type { EditorSession } from "./editor-session.ts";
import type { LeaveCheck } from "./leave-guard.ts";
import type { EditorToast } from "./notice-text.ts";
import { useAddLocale } from "./use-add-locale.ts";

interface UseLocaleActionsInput {
	/** 연 글. 아직 저장하지 않은 새 글이면 없다. */
	entry: Entry | null;
	hasBody: boolean;
	session: EditorSession | null;
	leaveCheck: LeaveCheck | null;
	onOpenEntry: (next: { id: string; locale?: string; replace?: boolean }) => void;
	pushToast: (toast: Omit<EditorToast, "id">) => void;
}

/** 편집 중인 글의 언어 바꾸기 · 더하기 · 원문 언어로 바꾸기 · 지우기. 편집한 것을 잃는 이동은 먼저 나가기 확인을 거친다. */
export function useLocaleActions({
	entry,
	hasBody,
	session,
	leaveCheck,
	onOpenEntry,
	pushToast,
}: UseLocaleActionsInput) {
	const id = entry?.id ?? "";
	// 원문은 넘기지 않는다: 나가기 확인에서 저장할 수 있어, 더할 때 원문을 새로 읽는다.
	const adding = useAddLocale(id, pushToast, hasBody);
	const [asking, setAsking] = useState<"setSource" | "remove" | null>(null);
	const mayLeave = async () => leaveCheck === null || (await leaveCheck.confirmLeave());

	return {
		adding: adding.pending,
		openLocale: async (locale: string) => {
			if (await mayLeave()) onOpenEntry({ id, locale });
		},
		addLocale: async (locale: string) => {
			if (!(await mayLeave())) return;
			await adding.add(locale, { added: () => onOpenEntry({ id, locale }), failed: () => session?.keep() });
		},
		askSetSource: () => setAsking("setSource"),
		askRemove: () => setAsking("remove"),
		dialogs: {
			asking,
			onCancel: () => setAsking(null),
			onConfirmSetSource: async () => {
				if (await session?.setSourceLocale()) setAsking(null);
			},
			onConfirmRemove: async () => {
				const sourceLocale = await session?.removeLocale();
				if (!sourceLocale) return;
				setAsking(null);
				onOpenEntry({ id, locale: sourceLocale, replace: true });
			},
		},
	};
}
