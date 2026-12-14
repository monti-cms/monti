import { Button, Icon, Menu, MenuItem, TagField, TagFieldAdd } from "@monti-cms/ui";
import { File as FileIcon, X } from "lucide-react";
import type { MediaItem } from "../../../data/types.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

/** 오프셋 포함 ISO 문자열을 `<input type="datetime-local">`용 로컬 문자열로 바꾼다. */
export function isoToDatetimeLocal(value: unknown): string {
	if (typeof value !== "string" || value.trim() === "") return "";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return "";
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

/** `<input type="datetime-local">` 값을 브라우저 오프셋이 포함된 ISO 문자열로 바꾼다. */
export function datetimeLocalToIso(raw: string): string | undefined {
	if (raw.trim() === "") return undefined;
	const parsed = new Date(raw);
	if (Number.isNaN(parsed.getTime())) return undefined;
	const offsetMin = -parsed.getTimezoneOffset();
	const sign = offsetMin >= 0 ? "+" : "-";
	const abs = Math.abs(offsetMin);
	const pad = (n: number) => String(n).padStart(2, "0");
	const hh = pad(Math.floor(abs / 60));
	const mm = pad(abs % 60);
	return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:00${sign}${hh}:${mm}`;
}

export function MultiChipField({
	items,
	choices,
	disabled,
	onChange,
}: {
	items: { id: string; label: string }[];
	choices: { value: string; label: string }[];
	disabled?: boolean;
	onChange: (next: string[]) => void;
}) {
	const m = useMessages();
	const selected = new Set(items.map((item) => item.id));
	const remaining = choices.filter((choice) => !selected.has(choice.value));
	return (
		<TagField
			items={items}
			disabled={disabled}
			onRemove={(id) => {
				if (disabled) return;
				onChange(items.filter((item) => item.id !== id).map((item) => item.id));
			}}
			removeLabel={m.editor.panel.removeTag}
			add={
				disabled || remaining.length === 0 ? null : (
					<Menu trigger={<TagFieldAdd>{m.editor.panel.addOption}</TagFieldAdd>}>
						{remaining.map((choice) => (
							<MenuItem key={choice.value} onClick={() => onChange([...items.map((item) => item.id), choice.value])}>
								{choice.label}
							</MenuItem>
						))}
					</Menu>
				)
			}
		/>
	);
}

export function MediaFieldPreview({
	value,
	many,
	mediaById,
	disabled,
	onChange,
}: {
	value: unknown;
	many?: boolean;
	mediaById: ReadonlyMap<string, MediaItem>;
	disabled?: boolean;
	onChange: (next: unknown) => void;
}) {
	const m = useMessages();
	const ids = many
		? Array.isArray(value)
			? value.filter((v): v is string => typeof v === "string")
			: []
		: typeof value === "string" && value !== ""
			? [value]
			: [];

	if (ids.length === 0) {
		return (
			<p
				className={`m-0 rounded-lg bg-fill px-3 py-2 text-muted text-type-label ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
			>
				{m.editor.panel.noMedia}
			</p>
		);
	}

	return (
		<div className="flex flex-col gap-2">
			{ids.map((id) => {
				const item = mediaById.get(id);
				const isImage = item?.mime_type.startsWith("image/") ?? false;
				return (
					<div key={id} className="flex items-center gap-2.5 rounded-lg bg-fill p-2">
						<div className="flex size-10 flex-none items-center justify-center overflow-hidden rounded-md bg-fill">
							{item && isImage ? (
								<img src={item.url} alt={item.filename} className="size-full object-cover" />
							) : (
								<Icon icon={FileIcon} size="sm" />
							)}
						</div>
						<span className="min-w-0 flex-1 truncate text-ink text-type-menu">{item?.filename ?? id}</span>
						{disabled ? null : (
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={`${item?.filename ?? id} ${m.editor.panel.remove}`}
								onClick={() => {
									if (many) {
										const rest = ids.filter((entry) => entry !== id);
										onChange(rest.length > 0 ? rest : undefined);
									} else {
										onChange(undefined);
									}
								}}
							>
								<Icon icon={X} size="sm" />
							</Button>
						)}
					</div>
				);
			})}
		</div>
	);
}
