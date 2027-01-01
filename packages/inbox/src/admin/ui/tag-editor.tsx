import { MultiSelect } from "@monti-cms/ui";
import { useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";
import { useInboxTags } from "./queries.ts";

/** 서버가 받는 태그의 가장 긴 길이와 최대 개수. */
const MAX_TAG = 50;
const MAX_TAGS = 30;

/** 조각의 태그 칸. 글 설정의 태그 칸처럼 쓰던 태그를 고르거나 새로 적어 바로 더한다. */
export function TagEditor({
	tags,
	disabled = false,
	onChange,
}: {
	tags: readonly string[];
	disabled?: boolean;
	onChange: (tags: readonly string[]) => void;
}) {
	const { api, m } = useInboxUi();
	const { tags: known } = useInboxTags(api);
	const [tooLong, setTooLong] = useState(false);
	const full = tags.length >= MAX_TAGS;
	// 아직 저장하지 않은 새 태그도 목록에 세워, 같은 것을 다시 만들지 않게 한다.
	const options = [...new Set([...known.map(({ tag }) => tag), ...tags])].map((tag) => ({ value: tag, label: tag }));
	const change = (next: readonly string[]) => {
		setTooLong(false);
		if (next.length <= MAX_TAGS) onChange(next);
	};
	const create = (name: string) => {
		const tag = name.trim();
		setTooLong(tag.length > MAX_TAG);
		if (full || tag === "" || tag.length > MAX_TAG) return false;
		if (!tags.includes(tag)) onChange([...tags, tag]);
		return true;
	};
	const problem = tooLong ? m.tagTooLong : full ? m.tagLimit : undefined;
	return (
		<div className="flex min-w-0 flex-col gap-1" onInput={() => setTooLong(false)}>
			<MultiSelect
				size="md"
				aria-label={m.tags}
				options={options}
				value={tags}
				placeholder={m.addTag}
				searchPlaceholder={m.addTag}
				emptyLabel={m.noTags}
				openLabel={m.openTags}
				removeLabel={m.removeTag}
				createLabel={m.createTag}
				disabled={disabled}
				invalid={tooLong}
				onCreateOption={create}
				onValueChange={change}
			/>
			{problem ? (
				<span role="status" className="text-ink-soft text-type-caption">
					{problem}
				</span>
			) : null}
		</div>
	);
}
