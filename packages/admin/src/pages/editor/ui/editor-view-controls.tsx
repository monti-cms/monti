import { Button, Icon, MenuItem, MenuSeparator, Tooltip } from "@monti-cms/ui";
import { useStatusBarActions, useStatusBarState } from "../../../entities/plugin/ui/status-bar-store.tsx";

// 편집 화면에서 플러그인의 전체 화면 모드를 여는 단추들. 어디에 서는지는 플러그인의 `placement`가 정한다.

/** `발행 및 글 작업` 메뉴에서 여는 전체 화면 모드들. */
export function EditorViewItems() {
	const { editorViews } = useStatusBarState();
	const { toggleEditorView } = useStatusBarActions();
	const views = editorViews.filter((view) => view.placement === "statusBar");
	if (views.length === 0) return null;
	return (
		<>
			{views.map((view) => (
				<MenuItem key={view.key} onAfterClose={() => toggleEditorView(view.key)}>
					{view.menuLabel}
				</MenuItem>
			))}
			<MenuSeparator />
		</>
	);
}

/** 우상단 막대에서 여는 전체 화면 모드들. 아이콘이 없으면 이름을 글자로 적는다. */
export function EditorViewButtons() {
	const { editorViews } = useStatusBarState();
	const { toggleEditorView } = useStatusBarActions();
	return editorViews
		.filter((view) => view.placement === "topbar")
		.map(({ key, menuLabel, item: { icon } }) =>
			icon ? (
				<Tooltip key={key} label={menuLabel}>
					<Button variant="quiet" size="md" iconOnly aria-label={menuLabel} onClick={() => toggleEditorView(key)}>
						<Icon icon={icon} />
					</Button>
				</Tooltip>
			) : (
				<Button key={key} variant="quiet" size="md" onClick={() => toggleEditorView(key)}>
					{menuLabel}
				</Button>
			),
		);
}
