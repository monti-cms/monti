import { type AdminPlugin, type AdminPluginApi, defineAdminPlugin } from "@monti-cms/admin";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Paperclip } from "lucide-react";
import { MESSAGES } from "./messages.ts";
import { canShowEntryReferences } from "./model/context.ts";
import { normalizeMediaFolder } from "./model/folder.ts";
import { codeOf } from "./ui/client.ts";
import { InboxProvider } from "./ui/inbox-context.tsx";
import { InboxPage } from "./ui/inbox-page.tsx";
import { InboxSlashPicker } from "./ui/inbox-slash-picker.tsx";
import { itemPath, nameOf } from "./ui/item-text.ts";
import { createPendingReferences } from "./ui/pending-references.ts";
import { itemOptions, useInboxTotal, useReferences } from "./ui/queries.ts";
import { ReferencesPopup } from "./ui/references-popup.tsx";

export interface InboxAdminPluginOptions {
	/** 인박스에서 올린 파일을 모을 최상위 미디어 폴더의 이름(기본 `"inbox"`). 없으면 처음 올릴 때 만든다. */
	mediaFolder?: string;
}

/** 미디어 상세의 `쓰는 곳`에 보일 조각의 이름과 자리. */
function useItemUse(id: string, api: AdminPluginApi) {
	const { data, error } = useQuery(itemOptions(api, id));
	if (codeOf(error) === "NOT_FOUND") return null;
	// 제목 없는 조각도 `null`이면 링크까지 사라지므로 대신할 이름을 준다.
	return data ? { label: nameOf(data, MESSAGES[api.language]), to: itemPath(id) } : undefined;
}

/** 인박스 화면: 사이드바의 `인박스`, 편집기 상태 줄의 `자료`, 본문 `/인박스` 슬래시 명령, 미디어의 `쓰는 곳`. */
export function createInboxAdminPlugin(options: InboxAdminPluginOptions = {}): AdminPlugin {
	const shared = { mediaFolder: normalizeMediaFolder(options.mediaFolder), pending: createPendingReferences() };
	return defineAdminPlugin({
		name: "inbox",
		pages: [
			{
				id: "inbox",
				label: (language) => MESSAGES[language].title,
				icon: Inbox,
				useBadge: useInboxTotal,
				Component: ({ api, search }) => (
					<InboxProvider api={api} {...shared}>
						<InboxPage search={search} />
					</InboxProvider>
				),
			},
		],
		statusBar: [
			{
				id: "references",
				label: ({ language = "ko" }) => MESSAGES[language].references,
				icon: Paperclip,
				frame: "none",
				when: canShowEntryReferences,
				useBadge: (api, context) => useReferences(api, shared.pending, context).total || undefined,
				Popup: ({ api, context, onClose }) => (
					<InboxProvider api={api} {...shared}>
						<ReferencesPopup key={shared.pending.nameOf(context)} context={context} onClose={onClose} />
					</InboxProvider>
				),
			},
		],
		editorSlash: [
			{
				id: "inbox",
				label: (language) => MESSAGES[language].slashLabel,
				keywords: MESSAGES.ko.slashKeywords,
				icon: Inbox,
				when: canShowEntryReferences,
				Picker: ({ api, context, insert, onClose }) => (
					<InboxProvider api={api} {...shared}>
						<InboxSlashPicker context={context} insert={insert} onClose={onClose} />
					</InboxProvider>
				),
			},
		],
		onEntryCreated: (api, event) => void shared.pending.created(api, event),
		onEditorSessionEnd: (_api, event) => shared.pending.ended(event),
		mediaUses: [
			{
				kind: "inbox",
				icon: Inbox,
				fallbackLabel: (language) => MESSAGES[language].detail,
				useResolve: useItemUse,
			},
		],
	});
}
