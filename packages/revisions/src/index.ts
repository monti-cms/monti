// 공개 출구: `@monti-cms/revisions` 발행 이력 플러그인과 타입 안전 클라이언트 헬퍼.
export { revisions, revisionsOf } from "./plugin";
export type {
	DryRunClient,
	RestoreResult,
	RestoreWarning,
	Revision,
	RevisionIdInput,
	RevisionRestoreInput,
	RevisionSummary,
	RevisionsClient,
	RevisionsListInput,
	RevisionsPluginOptions,
	TransactionClient,
} from "./types";
