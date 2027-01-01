// 공개 출구: 사이트가 페이지에 놓는 관리자 앱 한 벌과 화면 확장 플러그인의 모양. 스타일은 `@monti-cms/admin/styles.css`다.
export { MontiAdmin, type MontiAdminProps } from "./app/monti-admin.tsx";
export {
	type AdminDiagnoseContext,
	type AdminDiagnostic,
	type AdminEditorSessionEndEvent,
	type AdminEditorSlashItem,
	type AdminEditorSlashPickerProps,
	type AdminEntryCreatedEvent,
	type AdminPlugin,
	type AdminPluginApi,
	type AdminPluginContext,
	type AdminPluginEditorView,
	type AdminPluginEditorViewProps,
	type AdminPluginMediaUse,
	type AdminPluginMediaUseResolved,
	type AdminPluginPage,
	type AdminPluginPageProps,
	type AdminPluginPopupProps,
	type AdminPluginSettingsTab,
	type AdminPluginToolsTab,
	type AdminStatusBarItem,
	defineAdminPlugin,
	type PluginCallOptions,
	type PluginEntryWrite,
	type PluginInsertOptions,
	type PluginInvalidateScope,
	type PluginResource,
	type PluginUploadOptions,
} from "./entities/plugin/plugin.ts";
// 플러그인 페이지의 저장하지 않은 변경을 관리자의 이탈 확인으로 지키는 훅.
export { useUnsavedGuard } from "./entities/plugin/ui/unsaved-guard.tsx";
// 플러그인 화면이 관리자의 본문 편집기를 그대로 쓰는 부품.
export { DocEditor, type DocEditorProps } from "./pages/editor/index.ts";
// 서버에 직접 붙거나 파일 전송기를 바꿔 끼우는 데 쓰는 것. `<MontiAdmin />`은 이것들을 기본으로 쓴다.
export {
	createHttpAdminClient,
	type HttpAdminClient,
	type HttpAdminClientOptions,
} from "./shared/api/http-client.ts";
export { putFile, type UploadTransport } from "./shared/api/upload-transport.ts";
// 편집기 본문에서 맞춤 블록을 직접 고치는 컴포넌트(`editorComponents`)의 모양.
export type {
	EditorBlockComponents,
	EditorBlockComponentsFor,
	EditorBlockViewProps,
} from "./shared/lib/editor-block-view.ts";
// 본문 전체를 다루는 손잡이(`body`)와 본문 진단(`diagnose`)의 모양.
export type {
	AtomicBodyEdit,
	BodyDiagnoseContext,
	BodyDiagnostic,
	BodyMode,
	BodyRange,
	EditorBodySession,
	PickProseMode,
	PickTargetMode,
} from "./shared/lib/editor-body.ts";
// 본문의 코드 블록을 그리고 고치는 컴포넌트(`codeEditor`)의 모양.
export type {
	CodeDecoration,
	EditorCodeBlockConfig,
	EditorCodeBlockProps,
} from "./shared/lib/editor-code-block.ts";
// 맞춤 마크의 아이콘 · 이름과 전용 속성 편집 UI(`editorMarks`)의 모양.
export type {
	EditorMarkActionContext,
	EditorMarkCardProps,
	EditorMarkConfig,
	EditorMarkConfigs,
	EditorMarkConfigsFor,
	EditorMarkDraftViewProps,
	EditorMarkEditorProps,
	EditorMarkReadViewProps,
} from "./shared/lib/editor-marks.ts";
// 플러그인 화면이 관리자와 같은 제목 · 본문 모양으로 글을 읽고 두 글을 견주는 부품.
export { representativeTextFieldKey } from "./shared/lib/entry-title.ts";
export { isComposingKey } from "./shared/lib/keyboard.ts";
export type { SiteParts } from "./shared/lib/site-parts.ts";
export { diffWords } from "./shared/lib/text-diff.ts";
export { ReadingDoc, type ReadingDocProps } from "./shared/ui/reading-doc.tsx";
