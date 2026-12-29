import { Button, Field, Input, OptionAdd, OptionList, OptionRow, RowGrip } from "@monti-cms/ui";
import { type KeyboardEvent, useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../../shared/i18n/ko.ts";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { SortableArea, useSortableItem } from "../../../../shared/ui/sortable.tsx";
import { type FieldDraft, takePending } from "../../model/schema-draft.ts";
import { moveName, removeName } from "../../model/schema-edit.ts";
import type { DraftErrors } from "../../model/schema-save.ts";
import type { FormEditor } from "../use-settings-work.ts";

type ListKind = "option" | "branch";

function problemText(problem: DraftErrors["options"], kind: ListKind, m: Messages): string | undefined {
	const { option, branch, key } = m.settings.collections.problems;
	if (problem === undefined) return undefined;
	if (problem === "noOptions") return option.none;
	if (problem === "noBranches") return branch.none;
	if (problem === "empty") return (kind === "branch" ? branch : option).empty;
	return problem === "duplicate" ? option.duplicate : key[problem];
}

function OptionItem({
	name,
	index,
	fixed,
	onMove,
	onRemove,
}: {
	name: string;
	index: number;
	fixed: boolean;
	onMove: (name: string, delta: number) => void;
	onRemove: () => void;
}) {
	const m = useMessages().settings.collections;
	const { item, grip } = useSortableItem({ id: name, group: "options", index }, onMove);
	return (
		<OptionRow
			{...item}
			name={name}
			grip={<RowGrip place="inline" label={m.reorder(name)} {...grip} />}
			removeLabel={m.removeName(name)}
			fixed={fixed}
			onRemove={onRemove}
		/>
	);
}

/** 선택지나 분기의 이름 목록: 끌거나 화살표로 옮기고, ×로 빼고, 아래 칸에서 더한다. */
export function OptionEditor({
	kind,
	keepsLast,
	editor: { draft, round, errors, pending, change, report },
}: {
	kind: ListKind;
	/** 이미 있는 필드라 하나는 남겨야 하는지. */
	keepsLast: boolean;
	editor: FormEditor<FieldDraft>;
}) {
	const m = useMessages();
	const t = m.settings.collections;
	const names = draft.options;
	// 칸을 연 편집이 끝나면(저장 · 되돌리기) 함께 닫힌다.
	const [addingIn, setAddingIn] = useState<number | null>(null);
	const adding = addingIn === round;
	const problem = problemText(errors.options, kind, m);
	const isAdding = adding || problem !== undefined || draft.pending !== "";

	const move = (name: string, delta: number) => {
		if (!pending) change({ options: moveName(names, name, delta) });
	};
	const remove = (name: string) =>
		change({ options: keepsLast ? removeName(names, name) : names.filter((item) => item !== name) });
	const add = () => {
		const taken = takePending(draft);
		if (taken.ok) change({ options: taken.draft.options, pending: "" });
		else report({ options: taken.reason });
		setAddingIn(round);
	};
	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || isComposingKey(event)) return;
		event.preventDefault();
		add();
	};

	return (
		<SortableArea messages={t.drag} nameOf={(id) => id} onMove={move}>
			<OptionList
				title={t[kind].list}
				count={names.length}
				footer={
					isAdding ? (
						<Field error={problem}>
							<div className="flex items-center gap-2">
								<Input
									size="sm"
									aria-label={t[kind].name}
									autoComplete="off"
									// 방금 누른 `추가` 자리에 선 칸이라 바로 적을 수 있게 한다.
									autoFocus={adding}
									value={draft.pending}
									disabled={pending}
									onChange={(event) => change({ pending: event.target.value })}
									onKeyDown={handleKeyDown}
								/>
								<Button size="sm" disabled={pending} onClick={add}>
									{t[kind].add}
								</Button>
							</div>
						</Field>
					) : (
						<OptionAdd disabled={pending} onClick={() => setAddingIn(round)}>
							{t[kind].add}
						</OptionAdd>
					)
				}
			>
				{names.map((name, index) => (
					<OptionItem
						key={name}
						name={name}
						index={index}
						fixed={pending || (keepsLast && names.length === 1)}
						onMove={move}
						onRemove={() => remove(name)}
					/>
				))}
			</OptionList>
		</SortableArea>
	);
}
