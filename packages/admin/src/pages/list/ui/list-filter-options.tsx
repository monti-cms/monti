import { Button, Checkbox, Icon, PopoverItem, SearchInput, StatusDot } from "@monti-cms/ui";
import { Check } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ROW_STATUSES, type RowStatus, toggleStatus } from "../model/rows.ts";

export interface FilterOption {
	value: string;
	label: string;
}

/** 선택지가 이보다 많으면 팝오버 위에 검색칸을 둔다. */
const SEARCHABLE_OPTION_COUNT = 8;

function CheckRow({ label, checked, onToggle }: { label: ReactNode; checked: boolean; onToggle: () => void }) {
	return (
		<div className="state-layer flex h-8.5 shrink-0 items-center rounded-control">
			<Checkbox fullWidth label={label} checked={checked} onCheckedChange={onToggle} />
		</div>
	);
}

function ResetRow({ onReset }: { onReset: () => void }) {
	const m = useMessages();
	return (
		<div className="mt-1 flex shrink-0 justify-end border-line-soft border-t pt-1.5">
			<Button variant="quiet" size="xs" onClick={onReset}>
				{m.list.resetColumns}
			</Button>
		</div>
	);
}

/** `상태` 필터의 선택지. 여러 상태를 함께 고를 수 있다. */
export function StatusFilterOptions({
	isMultilingual,
	value,
	onChange,
	onReset,
}: {
	isMultilingual: boolean;
	value: readonly RowStatus[];
	onChange: (next: RowStatus[]) => void;
	onReset: () => void;
}) {
	const m = useMessages();
	const states = ROW_STATUSES.filter((state) => isMultilingual || state !== "untranslated");
	return (
		<div className="flex flex-col gap-0.5">
			{states.map((state) => (
				<CheckRow
					key={state}
					label={<StatusDot status={state} label={m.list.statusLabels[state]} />}
					checked={value.includes(state)}
					onToggle={() => onChange(toggleStatus(value, state))}
				/>
			))}
			{value.length > 0 ? <ResetRow onReset={onReset} /> : null}
		</div>
	);
}

/** 필드 필터(`relation` · `select` · `boolean`)의 선택지. 많으면 검색칸으로 좁히고 목록만 스크롤한다. */
export function FieldFilterOptions({
	label,
	many,
	options,
	value,
	onToggle,
	onReset,
}: {
	label: string;
	many: boolean;
	options: readonly FilterOption[];
	value: readonly string[];
	onToggle: (value: string) => void;
	onReset: () => void;
}) {
	const m = useMessages();
	const [query, setQuery] = useState("");
	const searchable = options.length > SEARCHABLE_OPTION_COUNT;
	const needle = query.trim().toLowerCase();
	const shown = options.filter((opt) => opt.label.toLowerCase().includes(needle));
	return (
		<div className={`flex min-h-0 flex-col gap-0.5 ${searchable ? "w-64" : "max-w-80"}`}>
			{searchable ? (
				<div className="shrink-0 pb-1.5">
					<SearchInput
						size="sm"
						value={query}
						onValueChange={setQuery}
						placeholder={m.list.searchPlaceholder}
						aria-label={`${label} ${m.list.searchPlaceholder}`}
					/>
				</div>
			) : null}
			<div className="flex max-h-60 min-h-0 flex-col gap-0.5 overflow-y-auto">
				{shown.map((opt) => {
					const selected = value.includes(opt.value);
					const name = (
						<span className="min-w-0 flex-1 truncate text-start" title={opt.label}>
							{opt.label}
						</span>
					);
					if (many) {
						return <CheckRow key={opt.value} label={name} checked={selected} onToggle={() => onToggle(opt.value)} />;
					}
					return (
						<div key={opt.value} className="shrink-0">
							<PopoverItem selected={selected} onClick={() => onToggle(opt.value)}>
								{name}
								<span className="inline-flex w-4 shrink-0 justify-end">
									{selected ? <Icon icon={Check} size="sm" /> : null}
								</span>
							</PopoverItem>
						</div>
					);
				})}
				{searchable && shown.length === 0 ? (
					<p className="m-0 px-2 py-2 text-ink-soft text-type-label">{m.editor.panel.emptyOptions}</p>
				) : null}
			</div>
			{value.length > 0 ? <ResetRow onReset={onReset} /> : null}
		</div>
	);
}
