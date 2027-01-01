import { isComposingKey } from "@monti-cms/admin";
import { Chip, Input } from "@monti-cms/ui";
import { type KeyboardEvent, useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";

/** 서버가 받는 태그의 가장 긴 길이와 최대 개수. */
const MAX_TAG = 50;
const MAX_TAGS = 30;

/** 태그 칩들과 더하는 칸. Enter나 쉼표로 더한다. */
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
	const [text, setText] = useState("");
	const full = tags.length >= MAX_TAGS;
	const add = () => {
		if (disabled || full) return;
		const tag = text.trim();
		if (tag !== "" && !tags.includes(tag)) onChange([...tags, tag]);
		setText("");
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if ((event.key !== "Enter" && event.key !== ",") || isComposingKey(event)) return;
		event.preventDefault();
		add();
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
			) : (
				<div className="w-28">
					<Input
						size="sm"
						aria-label={m.addTag}
						placeholder={m.addTag}
						maxLength={MAX_TAG}
						disabled={disabled}
						value={text}
						onValueChange={(next) => setText(next)}
						onKeyDown={onKeyDown}
						onBlur={add}
					/>
				</div>
			)}
		</div>
	);
}
