import { PopupList, PopupListItem } from "@monti-cms/ui";
import { useMemo } from "react";
import type { Block } from "../../../data/types.ts";
import { blockText, collectBlockTexts } from "../../../entities/entry/model/blocks.ts";
import { collectPluginDiagnostics } from "../../../entities/plugin/model/diagnostics.ts";
import type { AdminPluginContext } from "../../../entities/plugin/model/types.ts";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import {
	StatusBarIssuesContent,
	useStatusBarContext,
	useStatusBarIssues,
	useStatusBarSidePanel,
} from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { buildEditorIssues, type EditorIssue, type EditorIssues } from "../model/editor-issues.ts";
import { blocksById } from "../model/translation-model.ts";
import type { useEditorController } from "./use-editor-controller.ts";
import type { EditorTranslation } from "./use-editor-translation.ts";

// 편집 화면이 앱 공통 상태 줄에 알리는 것: 지금 글의 맥락(고치는 초안 포함)과 `확인할 일`(번역 확인 + 플러그인 진단).

interface UseEditorStatusBarInput {
	ctrl: ReturnType<typeof useEditorController>;
	translation: EditorTranslation;
	collection: string;
	id: string;
	locale?: string;
	sidePanelOpen?: boolean;
}

/** 지금 글의 맥락. 글을 읽는 동안이나 미번역 화면에서는 주소의 글 · 언어만 알린다. */
function editorContext({ ctrl, collection, id, locale }: UseEditorStatusBarInput): AdminPluginContext {
	const { state } = ctrl;
	if (!state) return { screen: "editor", collection, entryId: id, locale };
	const { slug, fields, body } = state.draft;
	return {
		screen: "editor",
		collection,
		entryId: state.entry.id,
		locale: state.entry.locale,
		draft: { slug, fields, body },
	};
}

/** 맥락을 알리고, 초안을 고치는 동안 플러그인 진단과 번역 확인을 모아 `확인할 일` 단추를 세운다. 발행본 보기에서는 없다. */
export function useEditorStatusBar(input: UseEditorStatusBarInput): EditorIssues {
	const { ctrl, translation, collection, sidePanelOpen = false } = input;
	const plugins = usePlugins();
	useStatusBarContext(editorContext(input));
	useStatusBarSidePanel(sidePanelOpen);
	const { state, data, session, isPublishedView } = ctrl;
	const editing = Boolean(session && state && data.collection) && !isPublishedView;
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
		() => buildEditorIssues({ status, titleKey: data.titleKey, diagnostics }),
		[status, data.titleKey, diagnostics],
	);
	useStatusBarIssues(
		editing && issues.items.length > 0 ? { count: issues.items.length, warning: issues.hasWarning } : null,
	);
	return issues;
}

/** 본문 블록의 짧은 설명: 글자가 있으면 그 글자를, 이미지·파일·표처럼 글자가 없으면 블록 종류 이름을 돌려준다. */
function blockDetail(
	block: Block,
	items: ReturnType<typeof useMessages>["editor"]["slash"]["items"],
): string | undefined {
	const text = blockText(block).trim() || collectBlockTexts(block.children ?? [])[0];
	if (text) return text;
	const labels: Record<string, string | undefined> = {
		image: items.image,
		file: items.file,
		table: items.table,
		codeBlock: items.codeBlock,
		divider: items.divider,
		quote: items.quote,
		bulletList: items.bulletList,
		orderedList: items.orderedList,
		checklist: items.checklist,
		footnote: items.footnote,
		footnoteDef: items.footnote,
		heading: items.h1,
		paragraph: items.paragraph,
	};
	return labels[block.type];
}

/** `확인할 일` 한 줄의 이름 · 갈래 · 설명. */
function useIssueRow(translation: EditorTranslation) {
	const m = useMessages();
	const t = m.editor.translation.issues;
	const slashItems = m.editor.slash.items;
	const sourceBlocks = useMemo(() => blocksById(translation.source?.body?.blocks ?? []), [translation.source]);
	const fieldLabel = (key: string) => translation.fields[key]?.label ?? key;
	return (issue: EditorIssue) => {
		if (issue.kind === "diagnostic") {
			const { label, detail, tone } = issue.diagnostic;
			return { label, detail, tone: tone ?? "neutral" };
		}
		const { target, state } = issue;
		const removed = translation.status?.removed_blocks.find((item) => item.id === target.key)?.seen_value;
		const block = target.kind === "removed" ? removed : sourceBlocks.get(target.key);
		const inBody = target.kind === "block" || target.kind === "removed";
		return {
			label: inBody ? t.body : fieldLabel(target.key),
			tag: t[state],
			tone: state === "unseen" ? ("neutral" as const) : ("warning" as const),
			detail: inBody && block ? blockDetail(block, slashItems) : undefined,
		};
	};
}

/** 열린 `확인할 일` 창의 목록. 줄을 고르면 창은 그대로 두고 그 자리로 옮겨 간다. */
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
				{issues.items.map((issue) => (
					<PopupListItem
						key={
							issue.kind === "diagnostic"
								? issue.diagnostic.key
								: `${issue.state}:${issue.target.kind}:${issue.target.key}`
						}
						{...rowOf(issue)}
						onClick={() => select(issue)}
					/>
				))}
			</PopupList>
		</StatusBarIssuesContent>
	);
}
