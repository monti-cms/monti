import { Anchored, FloatingCard } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Block } from "../../../data/types.ts";
import { usePluginApi } from "../../../entities/plugin/api/plugin-api.ts";
import { resolveEditorSlashItems } from "../../../entities/plugin/model/status-bar.ts";
import { PluginErrorBoundary } from "../../../entities/plugin/ui/plugin-error-boundary.tsx";
import { usePlugins } from "../../../entities/plugin/ui/plugins-provider.tsx";
import { useOptionalStatusBarContext } from "../../../entities/plugin/ui/status-bar-store.tsx";
import type { SiteRegistry } from "../model/block-registry.ts";
import type { PluginSlashRequest } from "./engine/body-host.tsx";
import { insertBodyBlocks } from "./engine/insert-body-blocks.ts";

/** 현재 편집 화면 맥락에 맞는 플러그인 `/` 슬래시 항목들. */
export function usePluginSlashItems() {
	const plugins = usePlugins();
	const context = useOptionalStatusBarContext();
	return useMemo(() => resolveEditorSlashItems(plugins, context), [plugins, context]);
}

export interface PluginSlashPopoverProps {
	editor: Editor;
	site: SiteRegistry;
	request: PluginSlashRequest;
	onClose: () => void;
}

/** 플러그인 `/` 슬래시 항목이 연 커서 아래 선택 창. 바깥을 누르면 닫히고 본문 초점으로 돌아간다. */
export function PluginSlashPopover({ editor, site, request, onClose }: PluginSlashPopoverProps) {
	const api = usePluginApi();
	const context = useOptionalStatusBarContext();
	const boxRef = useRef<HTMLDivElement>(null);
	const close = useCallback(() => {
		onClose();
		if (!editor.isDestroyed) editor.view.focus();
	}, [editor, onClose]);

	useEffect(() => {
		const onPointerDown = (event: PointerEvent) => {
			if (event.target instanceof Node && boxRef.current?.contains(event.target)) return;
			close();
		};
		window.addEventListener("pointerdown", onPointerDown, true);
		return () => window.removeEventListener("pointerdown", onPointerDown, true);
	}, [close]);

	const insert = useCallback((blocks: readonly Block[]) => insertBodyBlocks(editor, site, blocks), [editor, site]);
	const { Picker } = request.item;
	return (
		<Anchored anchor={request.anchor} place="below-start" overPanels>
			<div ref={boxRef}>
				<PluginErrorBoundary key={request.key} wrapError={(content) => <FloatingCard>{content}</FloatingCard>}>
					<Picker api={api} context={context} insert={insert} onClose={close} />
				</PluginErrorBoundary>
			</div>
		</Anchored>
	);
}
