import { Button, Icon, Input, ToggleButton } from "@monti-cms/ui";
import type { Editor } from "@tiptap/react";
import { Bold, Code, CornerDownLeft, Italic, Link2, Strikethrough, Underline, Unlink, X } from "lucide-react";
import { type FormEvent, type RefObject, useEffect, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isSafeHref } from "../model/editor-model.ts";

export interface FormattingToolbarProps {
	editor: Editor;
	top: number;
	left: number;
	toolbarRef: RefObject<HTMLDivElement | null>;
	onClose: () => void;
}

/** 본문에서 글자를 선택했을 때 뜨는 인라인 서식 막대. */
export function FormattingToolbar({ editor, top, left, toolbarRef, onClose }: FormattingToolbarProps) {
	const m = useMessages();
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
			data-monti-level="2"
			style={{ top, left }}
			className="absolute z-30 flex flex-col gap-1 rounded-xl border border-border bg-surface-2 p-1 shadow-2"
			onMouseDown={(event) => {
				if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
			}}
		>
			{linkOpen ? (
				<form onSubmit={applyLink} className="flex flex-col gap-1">
					<div className="flex items-center gap-1 ps-1.5">
						<span aria-hidden="true" className="flex flex-none text-muted">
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
						{editor.isActive("link") ? (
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
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("bold")}
						aria-label={m.editor.toolbar.bold}
						onClick={() => editor.chain().focus().toggleBold().run()}
					>
						<Icon icon={Bold} size="sm" />
					</ToggleButton>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("italic")}
						aria-label={m.editor.toolbar.italic}
						onClick={() => editor.chain().focus().toggleItalic().run()}
					>
						<Icon icon={Italic} size="sm" />
					</ToggleButton>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("underline")}
						aria-label={m.editor.toolbar.underline}
						onClick={() => editor.chain().focus().toggleUnderline().run()}
					>
						<Icon icon={Underline} size="sm" />
					</ToggleButton>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("strike")}
						aria-label={m.editor.toolbar.strike}
						onClick={() => editor.chain().focus().toggleStrike().run()}
					>
						<Icon icon={Strikethrough} size="sm" />
					</ToggleButton>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("code")}
						aria-label={m.editor.toolbar.code}
						onClick={() => editor.chain().focus().toggleCode().run()}
					>
						<Icon icon={Code} size="sm" />
					</ToggleButton>
					<ToggleButton
						size="sm"
						iconOnly
						pressed={editor.isActive("link")}
						aria-label={m.editor.toolbar.link}
						onClick={openLinkForm}
					>
						<Icon icon={Link2} size="sm" />
					</ToggleButton>
					{editor.isActive("link") ? (
						<Button variant="quiet" size="sm" iconOnly aria-label={m.editor.toolbar.linkRemove} onClick={removeLink}>
							<Icon icon={Unlink} size="sm" />
						</Button>
					) : null}
				</div>
			)}
		</div>
	);
}
