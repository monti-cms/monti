import { isComposingKey } from "@monti-cms/admin";
import { Button, Chip, Icon, Input, markDialogEscapeHandled } from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";

/** 서버가 받는 태그의 가장 긴 길이와 최대 개수. */
const MAX_TAG = 50;
const MAX_TAGS = 30;

/** 태그 칩들과 `+ 태그` 인라인 추가 단추. 누르면 입력칸으로 바뀌고 Enter나 쉼표로 더한다. */
export function TagEditor({
	tags,
	disabled = false,
	onChange,
}: {
	tags: readonly string[];
	disabled?: boolean;
	onChange: (tags: readonly string[]) => void;
}) {
	const { m } = useInboxUi();
	const [editing, setEditing] = useState(false);
	const [text, setText] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const full = tags.length >= MAX_TAGS;
	useEffect(() => {
		if (editing) inputRef.current?.focus();
	}, [editing]);
	const commit = (closeAfter: boolean) => {
		if (!disabled && !full) {
			const tag = text.trim();
			if (tag !== "" && !tags.includes(tag)) onChange([...tags, tag]);
		}
		setText("");
		if (closeAfter) setEditing(false);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) return;
		if (event.key === "Escape") {
			markDialogEscapeHandled(event.nativeEvent);
			event.preventDefault();
			setText("");
			setEditing(false);
			return;
		}
		if (event.key !== "Enter" && event.key !== ",") return;
		event.preventDefault();
		commit(false);
	};
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{tags.map((tag) => (
				<Chip
					key={tag}
					removeLabel={m.removeTag(tag)}
					onRemove={disabled ? undefined : () => onChange(tags.filter((item) => item !== tag))}
				>
					{tag}
				</Chip>
			))}
			{full ? (
				<span className="text-ink-soft text-type-caption">{m.tagLimit}</span>
			) : editing ? (
				<div className="w-32">
					<Input
						ref={inputRef}
						size="sm"
						aria-label={m.addTag}
						placeholder={m.addTag}
						maxLength={MAX_TAG}
						disabled={disabled}
						value={text}
						onValueChange={setText}
						onKeyDown={onKeyDown}
						onBlur={() => commit(true)}
					/>
				</div>
			) : (
				<Button variant="quiet" size="xs" disabled={disabled} aria-label={m.addTag} onClick={() => setEditing(true)}>
					<Icon icon={Plus} size="sm" />
					{m.tagButton}
				</Button>
			)}
		</div>
	);
}
