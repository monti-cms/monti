// 공개 출구: `@monti-cms/inbox` 인박스 플러그인과 타입 안전 클라이언트 헬퍼.
export { inbox, inboxOf } from "./plugin";
export type {
	DryRunClient,
	InboxClient,
	InboxCreateInput,
	InboxDeleteInput,
	InboxDryRunClient,
	InboxEntryLink,
	InboxItem,
	InboxItemSummary,
	InboxLink,
	InboxListInput,
	InboxPluginOptions,
	InboxStatus,
	InboxTagCount,
	InboxTagsInput,
	InboxTransactionClient,
	InboxUpdateInput,
	TransactionClient,
} from "./types";
