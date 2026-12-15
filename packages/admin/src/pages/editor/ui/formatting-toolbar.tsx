import { Button, Icon, Input, ToggleButton } from "@monti-cms/ui";
import { type Editor, useEditorState } from "@tiptap/react";
import {
	Asterisk,
	Bold,
	Code,
	CornerDownLeft,
	Italic,
	Link2,
	type LucideIcon,
	Strikethrough,
	Subscript,
	Superscript,
	Underline,
	Unlink,
	X,
} from "lucide-react";
import { type FormEvent, type RefObject, useEffect, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isSafeHref } from "../model/editor-model.ts";
import { canInsertFootnote, insertFootnote } from "./engine/footnote-tree.ts";

export interface FormattingToolbarProps {
	editor: Editor;
	top: number;
	left: number;
	toolbarRef: RefObject<HTMLDivElement | null>;
	onClose: () => void;
}

type ToolbarMark = "bold" | "italic" | "underline" | "strike" | "code" | "sup" | "sub";

/** 켜고 끄는 서식. 위첨자와 아래첨자는 함께 쓰지 않으므로 하나를 켜면 다른 하나(`instead`)를 끈다. */
const MARKS: readonly { mark: ToolbarMark; icon: LucideIcon; instead?: ToolbarMark }[] = [
	{ mark: "bold", icon: Bold },
	{ mark: "italic", icon: Italic },
	{ mark: "underline", icon: Underline },
	{ mark: "strike", icon: Strikethrough },
	{ mark: "code", icon: Code },
	{ mark: "sup", icon: Superscript, instead: "sub" },
	{ mark: "sub", icon: Subscript, instead: "sup" },
];

/** 본문에서 글자를 선택했을 때 뜨는 인라인 서식 막대. */
export function FormattingToolbar({ editor, top, left, toolbarRef, onClose }: FormattingToolbarProps) {
	const m = useMessages();
	const active = useEditorState({
		editor,
		selector: ({ editor: now }) => ({
			marks: MARKS.map(({ mark }) => mark).filter((mark) => now.isActive(mark)),
			link: now.isActive("link"),
			canFootnote: canInsertFootnote(now.state),
		}),
	});
	const currentHref = String(editor.getAttributes("link").href ?? "");
	const [linkOpen, setLinkOpen] = useState(false);
	const [href, setHref] = useState(currentHref);
	const [linkError, setLinkError] = useState<string | null>(null);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.isComposing || event.keyCode === 229) return;
			if (event.key !== "Escape") return;
			event.preventDefault();
			if (linkOpen) {
				setLinkOpen(false);
				setLinkError(null);
				editor.commands.focus();
			} else {
				onClose();
				editor.commands.focus();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [editor, linkOpen, onClose]);

	function addFootnote() {
		editor
			.chain()
			.command(({ tr }) => {
				insertFootnote(tr);
				return true;
			})
			.focus()
			.run();
	}

	function openLinkForm() {
		setHref(String(editor.getAttributes("link").href ?? ""));
		setLinkError(null);
		setLinkOpen((prev) => !prev);
	}

	function applyLink(event: FormEvent) {
		event.preventDefault();
		const trimmed = href.trim();
		if (!isSafeHref(trimmed)) {
			setLinkError(m.editor.validationLinkInvalid);
			return;
		}
		editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
		setLinkError(null);
		setLinkOpen(false);
	}

	function removeLink() {
		editor.chain().focus().extendMarkRange("link").unsetLink().run();
		setHref("");
		setLinkError(null);
		setLinkOpen(false);
	}

	return (
		<div
			ref={toolbarRef}
			role="toolbar"
			aria-label={m.editor.toolbar.label}
			data-monti-surface="popover"
			style={{ top, left }}
			className="absolute z-30 flex flex-col gap-1 rounded-around-1 bg-popover p-1 shadow-float"
			onMouseDown={(event) => {
				if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
			}}
		>
			{linkOpen ? (
				<form onSubmit={applyLink} className="flex flex-col gap-1">
					<div className="flex items-center gap-1 ps-1.5">
						<span aria-hidden="true" className="flex flex-none text-ink-soft">
							<Icon icon={Link2} size="sm" />
						</span>
						<div className="w-56">
							<Input
								size="sm"
								value={href}
								onChange={(event) => {
									setHref(event.target.value);
									if (linkError) setLinkError(null);
								}}
								placeholder={m.editor.toolbar.linkPlaceholder}
								aria-label={m.editor.toolbar.link}
								aria-invalid={linkError !== null || undefined}
								autoFocus
							/>
						</div>
						<Button type="submit" variant="primary" size="sm" iconOnly aria-label={m.editor.toolbar.linkApply}>
							<Icon icon={CornerDownLeft} size="sm" />
						</Button>
						{active.link ? (
							<Button variant="quiet" size="sm" iconOnly aria-label={m.editor.toolbar.linkRemove} onClick={removeLink}>
								<Icon icon={Unlink} size="sm" />
							</Button>
						) : null}
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={m.cancel}
							onClick={() => {
								setLinkOpen(false);
								setLinkError(null);
								editor.commands.focus();
							}}
						>
							<Icon icon={X} size="sm" />
						</Button>
					</div>
					{linkError ? (
						<p role="alert" className="m-0 px-1.5 pb-0.5 text-danger text-type-caption">
							{linkError}
						</p>
					) : null}
				</form>
			) : (
				<div className="flex items-center gap-0.5">
					{MARKS.map(({ mark, icon, instead }) => (
						<ToggleButton
							key={mark}
							size="sm"
							iconOnly
							pressed={active.marks.includes(mark)}
							aria-label={m.editor.toolbar[mark]}
							onClick={() => {
								const chain = editor.chain().focus();
								(instead ? chain.unsetMark(instead) : chain).toggleMark(mark).run();
							}}
						>
							<Icon icon={icon} size="sm" />
						</ToggleButton>
					))}
					{active.canFootnote ? (
						<Button variant="quiet" size="sm" iconOnly aria-label={m.editor.toolbar.footnote} onClick={addFootnote}>
							<Icon icon={Asterisk} size="sm" />
						</Button>
					) : null}
					<ToggleButton
						size="sm"
						iconOnly
						pressed={active.link}
						aria-label={m.editor.toolbar.link}
						onClick={openLinkForm}
					>
						<Icon icon={Link2} size="sm" />
					</ToggleButton>
					{active.link ? (
						<Button variant="quiet" size="sm" iconOnly aria-label={m.editor.toolbar.linkRemove} onClick={removeLink}>
							<Icon icon={Unlink} size="sm" />
						</Button>
					) : null}
				</div>
			)}
		</div>
	);
}
