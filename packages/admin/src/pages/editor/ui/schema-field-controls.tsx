import { FileRow } from "@monti-cms/ui";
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
				className={`m-0 rounded-control bg-fill px-3 py-2 text-ink-soft text-type-label ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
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
				const name = item?.filename ?? id;
				return (
					<FileRow
						key={id}
						name={name}
						image={item && isImage ? item.url : undefined}
						removeLabel={`${name} ${m.editor.panel.remove}`}
						onRemove={
							disabled
								? undefined
								: () => {
										const rest = ids.filter((entry) => entry !== id);
										onChange(many && rest.length > 0 ? rest : undefined);
									}
						}
					/>
				);
			})}
		</div>
	);
}
