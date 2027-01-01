import { PopupList, PopupListItem, PopupListSeparator } from "@monti-cms/ui";
import { Fragment, type RefObject, useMemo } from "react";
import { collectPluginDiagnostics } from "../../../entities/plugin/model/diagnostics.ts";
import type { AdminPluginContext } from "../../../entities/plugin/model/types.ts";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import {
	StatusBarIssuesContent,
	useStatusBarContext,
	useStatusBarIssues,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useStatusBarState } from "../../../entities/plugin/ui/status-bar-store.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { describeBodyBlock, placedBlocks } from "../model/body-block-label.ts";
import type { MarkDiagnostic } from "../model/body-diagnostics.ts";
import { buildEditorIssues, type EditorIssue, type EditorIssues, issueGroup } from "../model/editor-issues.ts";
import { isDirty, isNewEntry } from "../model/editor-session.ts";
import type { BodyEditorHandle } from "./engine/use-body-handle.ts";
import type { useEditorController } from "./use-editor-controller.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";
import { usePluginEntry } from "./use-plugin-entry.ts";

// 편집 화면이 앱 공통 상태 줄에 알리는 것: 지금 글의 맥락(고치는 초안 포함)과 `확인할 일`(번역 확인 + 본문 · 플러그인 진단).

interface UseEditorStatusBarInput {
	ctrl: ReturnType<typeof useEditorController>;
	translation: EditorTranslation;
	collection: string;
	id: string;
	locale?: string;
	/** 초안 본문에서 맞춤 마크가 찾은 것. */
	bodyDiagnostics: readonly MarkDiagnostic[];
	/** 본문 편집기 손잡이(`api.insertBodyBlocks` 연결용). */
	bodyEditorRef?: RefObject<BodyEditorHandle | null>;
}

/** 지금 글의 맥락. 글을 읽는 동안이나 미번역 화면에서는 주소의 글 · 언어만 알린다. */
function editorContext({ ctrl, collection, id, locale }: UseEditorStatusBarInput): AdminPluginContext {
	const { state, editorSessionId } = ctrl;
	if (!state) return { screen: "editor", collection, entryId: id, editorSessionId, locale };
	const { slug, fields, body } = state.draft;
	return {
		screen: "editor",
		collection,
		collectionSchema: ctrl.data.collection,
		entryId: state.entry.id,
		editorSessionId,
		locale: state.entry.locale,
		entry: isNewEntry(state) ? undefined : state.entry,
		isDirty: isDirty(state),
		draft: { slug, fields, body },
	};
}

/** 맥락을 알리고, 초안을 고치는 동안 본문 · 플러그인 진단과 번역 확인을 모아 `확인할 일` 단추를 세운다. 발행본 보기와 플러그인의 전체 화면 모드에서는 없다. */
export function useEditorStatusBar(input: UseEditorStatusBarInput): EditorIssues {
	const { ctrl, translation, collection, bodyDiagnostics } = input;
	const plugins = usePlugins();
	useStatusBarContext(editorContext(input));
	const { state, data, session, isPublishedView } = ctrl;
	const { editorView } = useStatusBarState();
	usePluginEntry(session, ctrl.showDraft, {
		bodyEditorRef: input.bodyEditorRef,
		canInsertBody: Boolean(session && state && data.collection) && !isPublishedView,
		editorSessionId: ctrl.editorSessionId,
	});
	const editing = Boolean(session && state && data.collection) && !isPublishedView && editorView === null;
	const entry = state?.entry;
	const draft = state?.draft;
	const schema = data.collection;
	const diagnostics = useMemo(
		() =>
			editing && entry && draft && schema
				? collectPluginDiagnostics(plugins, {
						collection,
						collectionSchema: schema,
						entryId: entry.id,
						locale: entry.locale,
						sourceLocale: entry.source_locale,
						slug: draft.slug,
						fields: draft.fields,
						body: draft.body,
					})
				: [],
		[editing, plugins, collection, schema, entry, draft],
	);
	const status = editing && translation.isTranslation ? translation.status : undefined;
	const issues = useMemo(
		() =>
			buildEditorIssues({
				status,
				titleKey: data.titleKey,
				diagnostics: editing ? [...bodyDiagnostics, ...diagnostics] : [],
			}),
		[status, data.titleKey, editing, bodyDiagnostics, diagnostics],
	);
	useStatusBarIssues(
		editing && issues.items.length > 0 ? { count: issues.items.length, warning: issues.hasWarning } : null,
	);
	return issues;
}

/** 번역 상태마다 갈래 이름의 결. 원문이 사라진 것은 `RemovedSourcePopover`와 같은 빨강이다. */
const STATE_TONE = { outdated: "warning", removed: "danger", unseen: "neutral" } as const;

/** `확인할 일` 한 줄의 이름 · 갈래 · 설명. */
function useIssueRow(translation: EditorTranslation) {
	const m = useMessages();
	const t = m.editor.translation.issues;
	const names = { body: t.body, heading: m.editor.toolbar.heading, items: m.editor.slash.items };
	const sourceBlocks = useMemo(() => placedBlocks(translation.source?.body?.blocks ?? []), [translation.source]);
	const fieldLabel = (key: string) => translation.fields[key]?.label ?? key;
	return (issue: EditorIssue) => {
		if (issue.kind === "diagnostic") {
			const { label, tag, detail, tone } = issue.diagnostic;
			return { label, tag, detail, tone: tone ?? "neutral" };
		}
		const { target, state } = issue;
		const status = { tag: t[state], tone: STATE_TONE[state] };
		if (target.kind === "title" || target.kind === "field") return { label: fieldLabel(target.key), ...status };
		const removed = translation.status?.removed_blocks.find((item) => item.id === target.key)?.seen_value;
		const placed = target.kind === "removed" ? removed && { block: removed } : sourceBlocks.get(target.key);
		return { ...(placed ? describeBodyBlock(placed, names) : { label: t.body }), ...status };
	};
}

const issueKey = (issue: EditorIssue) =>
	issue.kind === "diagnostic" ? issue.diagnostic.key : `${issue.state}:${issue.target.kind}:${issue.target.key}`;

/** 열린 `확인할 일` 창의 목록. 갈래가 바뀌는 곳에 가로 선을 긋는다. 줄을 고르면 창은 그대로 두고 그 자리로 옮겨 간다. */
export function EditorIssuesList({ issues, translation }: { issues: EditorIssues; translation: EditorTranslation }) {
	const m = useMessages();
	const rowOf = useIssueRow(translation);
	const select = (issue: EditorIssue) => {
		if (issue.kind === "translation") translation.jump.goTo(issue.target, issue.state);
		else if (issue.diagnostic.target) translation.jump.goToDiagnostic(issue.diagnostic.target);
	};
	return (
		<StatusBarIssuesContent>
			<PopupList label={m.statusBar.issues}>
				{issues.items.map((issue, index) => {
					const before = issues.items[index - 1];
					return (
						<Fragment key={issueKey(issue)}>
							{before && issueGroup(before) !== issueGroup(issue) ? <PopupListSeparator /> : null}
							<PopupListItem {...rowOf(issue)} onClick={() => select(issue)} />
						</Fragment>
					);
				})}
			</PopupList>
		</StatusBarIssuesContent>
	);
}
