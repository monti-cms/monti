import { Button, Field, FileRow } from "@monti-cms/ui";
import { type MediaRef, useMediaRef } from "../../../entities/media/ui/media-library.tsx";
import { usePickMedia } from "../../../entities/media/ui/media-workspace.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { mergeMediaIds, resolveMediaUrl } from "../model/media-refs.ts";

/** 필드에 보일 미디어 이름. 파일 이름을 모르는 동안에도 id는 보이지 않는다. */
function mediaRefName(ref: MediaRef, m: Messages): string {
	if (ref.item) return ref.item.filename;
	if (ref.status === "missing") return m.media.missing;
	return ref.status === "error" ? m.media.loadErrorTitle : m.list.loading;
}

interface MediaFieldRowProps {
	id: string;
	onReplace?: () => void;
	onRemove?: () => void;
}

function MediaFieldRow({ id, onReplace, onRemove }: MediaFieldRowProps) {
	const m = useMessages();
	const ref = useMediaRef(id);
	const name = mediaRefName(ref, m);
	const isImage = ref.item?.mime_type.startsWith("image/") ?? false;
	return (
		<FileRow
			name={name}
			image={isImage ? (ref.preview ?? resolveMediaUrl(ref.item)) : undefined}
			onReplace={onReplace}
			replaceLabel={m.editor.panel.change}
			removeLabel={`${name} ${m.editor.panel.remove}`}
			onRemove={onRemove}
		/>
	);
}

/** 필드 값에서 미디어 id만 골라낸다. */
function mediaIdsOf(value: unknown, many: boolean): string[] {
	const values = many ? (Array.isArray(value) ? value : []) : [value];
	return values.filter((id): id is string => typeof id === "string" && id !== "");
}

export interface MediaFieldProps {
	label: string;
	error?: string;
	value: unknown;
	many?: boolean;
	disabled?: boolean;
	onChange: (next: unknown) => void;
}

/**
 * 스키마 `media` 필드. 단건은 비었으면 `미디어 선택`, 골랐으면 파일 줄 안에 `바꾸기`가 있고, 다건은 라벨 줄 끝에 `추가`가 있다.
 * 읽기 전용이면 버튼을 두지 않는다.
 */
export function MediaField({ label, error, value, many = false, disabled = false, onChange }: MediaFieldProps) {
	const m = useMessages();
	const pickMedia = usePickMedia();
	const ids = mediaIdsOf(value, many);

	function removeId(id: string) {
		const rest = ids.filter((each) => each !== id);
		onChange(many && rest.length > 0 ? rest : undefined);
	}

	function openPicker() {
		pickMedia({
			many,
			onPick: (items) => {
				const added = items.map((item) => item.id);
				onChange(many ? mergeMediaIds(ids, added) : added[0]);
			},
		});
	}

	const add =
		many && !disabled ? (
			<Button variant="quiet" size="xs" onClick={openPicker}>
				{m.editor.panel.addTag}
			</Button>
		) : undefined;
	return (
		<Field label={label} error={error} trail={add}>
			{ids.length === 0 && disabled ? (
				<p className="m-0 w-full cursor-not-allowed rounded-control bg-fill px-3 py-2 text-ink-soft text-type-label opacity-40">
					{m.editor.panel.noMedia}
				</p>
			) : null}
			{ids.length > 0 ? (
				<div className="flex flex-col gap-2">
					{ids.map((id) => (
						<MediaFieldRow
							key={id}
							id={id}
							onReplace={many || disabled ? undefined : openPicker}
							onRemove={disabled ? undefined : () => removeId(id)}
						/>
					))}
				</div>
			) : null}
			{ids.length === 0 && !many && !disabled ? (
				<div>
					<Button variant="secondary" size="sm" onClick={openPicker}>
						{m.editor.panel.pickMedia}
					</Button>
				</div>
			) : null}
		</Field>
	);
}
