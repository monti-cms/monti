import { ModeBar } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import { Link2 } from "lucide-react";
import { createContext, type ReactNode, useContext, useLayoutEffect, useMemo } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { BodyMode } from "../../../shared/lib/editor-body.ts";
import { selectedProse } from "./engine/body-edit.ts";

type SetBar = (bar: ReactNode) => void;

/** 본문이 띄운 막대를 판 아래 가운데에 세우는 곳. 없으면 본문이 제 칸 아래에 세운다. */
const ModeDockContext = createContext<SetBar | null>(null);

export const ModeDockProvider = ModeDockContext.Provider;

interface BodyModeBarProps {
	editor: Editor;
	mode: BodyMode;
	onConfirm: () => void;
	onLeave: () => void;
}

/** 본문에서 고르기를 기다리는 동안의 안내와 `취소`. 글자를 고르는 중이고 확정할 글자가 있으면 확정하는 단추도 선다. */
function BodyModeBar({ editor, mode, onConfirm, onLeave }: BodyModeBarProps) {
	const m = useMessages();
	const canConfirm = useEditorState({ editor, selector: ({ editor: now }) => selectedProse(now.state) !== null });
	const action =
		mode.kind === "pick-prose" && canConfirm
			? { label: mode.actionLabel ?? m.editor.modeConfirm, shortcut: "Enter", onClick: onConfirm }
			: undefined;
	return (
		<ModeBar icon={Link2} action={action} cancelLabel={mode.cancelLabel ?? m.cancel} shortcut="Esc" onCancel={onLeave}>
			{mode.label}
		</ModeBar>
	);
}

/** 고르기를 기다리는 막대를 판 아래 가운데에 띄운다. */
export function DockedModeBar({ editor, mode, onConfirm, onLeave }: BodyModeBarProps) {
	const dock = useContext(ModeDockContext);
	const bar = useMemo(
		() => <BodyModeBar editor={editor} mode={mode} onConfirm={onConfirm} onLeave={onLeave} />,
		[editor, mode, onConfirm, onLeave],
	);
	useLayoutEffect(() => {
		dock?.(bar);
		return () => dock?.(null);
	}, [dock, bar]);
	if (dock) return null;
	return (
		<div className="pointer-events-none sticky bottom-4 z-20 flex justify-center *:pointer-events-auto">{bar}</div>
	);
}
