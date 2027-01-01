import { isComposingKey } from "@monti-cms/admin";
import { Chip, Input } from "@monti-cms/ui";
import { type KeyboardEvent, useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";

/** 서버가 받는 태그의 가장 긴 길이. */
const MAX_TAG = 50;

/** 태그 칩들과 더하는 칸. Enter나 쉼표로 더한다. */
export function TagEditor({
	tags,
	onChange,
}: {
	tags: readonly string[];
	onChange: (tags: readonly string[]) => void;
}) {
	const { m } = useInboxUi();
	const [text, setText] = useState("");
	const add = () => {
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
				<Chip key={tag} removeLabel={m.removeTag(tag)} onRemove={() => onChange(tags.filter((item) => item !== tag))}>
					{tag}
				</Chip>
			))}
			<div className="w-28">
				<Input
					size="sm"
					aria-label={m.addTag}
					placeholder={m.addTag}
					maxLength={MAX_TAG}
					value={text}
					onValueChange={(next) => setText(next)}
					onKeyDown={onKeyDown}
					onBlur={add}
				/>
			</div>
		</div>
	);
}
