import { Field, MultiSelect, Select } from "@monti-cms/ui";
import { type ReactNode, useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 아무것도 고르지 않은 선택지의 값. */
export const NONE_VALUE = "__none__";

/** `select` · `relation` 필드: 하나면 고르는 칸, 여럿이면 꼬리표 칸. */
export function ChoiceField({
	label,
	error,
	help,
	many,
	value,
	choices,
	disabled,
	noneLabel,
	creating = false,
	source,
	onCreateOption,
	onChange,
}: {
	label: string;
	error?: string;
	/** 칸 아래의 설명. 오류가 있으면 오류가 대신 선다. */
	help?: string;
	many?: boolean;
	value: unknown;
	choices: { value: string; label: string }[];
	disabled: boolean;
	noneLabel: string;
	creating?: boolean;
	/** 칸 이름 옆에 서는 표시(`필수`, 원문 상태 단추). */
	source?: ReactNode;
	onCreateOption?: (name: string) => Promise<string | null>;
	onChange: (next: unknown) => void;
}) {
	const m = useMessages();
	const arr = Array.isArray(value) ? value.map(String) : [];
	const latestArrRef = useRef(arr);
	latestArrRef.current = arr;
	if (many) {
		return (
			<Field label={label} error={error} help={help} source={source}>
				<MultiSelect
					size="md"
					aria-label={label}
					options={choices}
					value={arr}
					placeholder={noneLabel}
					searchPlaceholder={m.list.searchPlaceholder}
					emptyLabel={m.editor.panel.emptyOptions}
					openLabel={m.editor.panel.openOptions(label)}
					removeLabel={m.editor.panel.removeTag}
					createLabel={m.editor.panel.createOption}
					creating={creating}
					onCreateOption={
						onCreateOption
							? async (name) => {
									const createdId = await onCreateOption(name);
									if (!createdId) return false;
									const current = latestArrRef.current;
									if (!current.includes(createdId)) onChange([...current, createdId]);
									return true;
								}
							: undefined
					}
					disabled={disabled}
					invalid={Boolean(error)}
					onValueChange={(next) => onChange(next.length > 0 ? next : undefined)}
				/>
			</Field>
		);
	}
	return (
		<Field label={label} error={error} help={help} source={source}>
			<Select
				size="md"
				aria-label={label}
				disabled={disabled}
				invalid={Boolean(error)}
				value={typeof value === "string" ? value : NONE_VALUE}
				options={[{ value: NONE_VALUE, label: noneLabel }, ...choices]}
				onValueChange={(next) => onChange(next === NONE_VALUE ? undefined : next)}
			/>
		</Field>
	);
}
