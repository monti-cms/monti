import { defineAdminPlugin } from "@monti-cms/admin";
import { History } from "lucide-react";
import { canShowRevisions } from "./model/guard.ts";
import { HistoryView } from "./ui/history-view.tsx";
import { useRevisionTotal } from "./ui/use-revision-list.ts";

/** 발행 이력 화면: 편집기의 `발행 및 글 작업` 메뉴와 상태 줄 `이력` 단추에서 연다. */
export default defineAdminPlugin({
	name: "revisions",
	editorViews: [
		{
			id: "history",
			icon: History,
			label: "이력",
			menuLabel: "발행 이력",
			when: canShowRevisions,
			useBadge: useRevisionTotal,
			Component: HistoryView,
		},
	],
});
