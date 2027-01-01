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
	onPendingChange,
}: {
	tags: readonly string[];
	disabled?: boolean;
	onChange: (tags: readonly string[]) => void;
	/** 입력 중 아직 확정하지 않은 태그 문자열을 바깥에 알린다(바깥 클릭 저장 시 누락 방지). */
	onPendingChange?: (pending: string) => void;
}) {
	const { m } = useInboxUi();
	const [editing, setEditing] = useState(false);
	const [text, setText] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const restoreFocusRef = useRef(false);
	const full = tags.length >= MAX_TAGS;
	useEffect(() => {
		if (editing) {
			inputRef.current?.focus();
		} else if (restoreFocusRef.current) {
			restoreFocusRef.current = false;
			triggerRef.current?.focus();
		}
	}, [editing]);
	const updateText = (next: string) => {
		setText(next);
		onPendingChange?.(next);
	};
	const commit = (closeAfter: boolean) => {
		if (!disabled && !full) {
			const tag = text.trim();
			if (tag !== "" && !tags.includes(tag)) onChange([...tags, tag]);
		}
		updateText("");
		if (closeAfter) setEditing(false);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (isComposingKey(event)) return;
		if (event.key === "Escape") {
			markDialogEscapeHandled(event.nativeEvent);
			event.preventDefault();
			updateText("");
			restoreFocusRef.current = true;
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
						onValueChange={updateText}
						onKeyDown={onKeyDown}
						onBlur={() => commit(true)}
					/>
				</div>
			) : (
				<Button
					ref={triggerRef}
					variant="quiet"
					size="sm"
					alignStart={tags.length === 0}
					disabled={disabled}
					aria-label={m.addTag}
					onClick={() => setEditing(true)}
				>
					<Icon icon={Plus} size="sm" />
					{m.tagButton}
				</Button>
			)}
		</div>
	);
}
