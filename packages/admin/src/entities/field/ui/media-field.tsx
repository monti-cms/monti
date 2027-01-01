import { Button, Field, FileRow, FileSlot } from "@monti-cms/ui";
import { type ReactNode, useEffect, useRef } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { mergeMediaIds, resolveMediaUrl } from "../../media/model/media-refs.ts";
import { type MediaRef, useMediaRef } from "../../media/ui/media-library.tsx";
import { usePickMedia } from "../../media/ui/media-workspace.tsx";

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
	/** 칸 아래의 설명. 오류가 있으면 오류가 대신 선다. */
	help?: string;
	value: unknown;
	many?: boolean;
	disabled?: boolean;
	/** 칸 이름 옆에 서는 표시(`필수`, 원문 상태 단추). */
	source?: ReactNode;
	onChange: (next: unknown) => void;
}

/**
 * 스키마 `media` 필드. 비었으면 파일 줄과 같은 크기의 `미디어 선택` 칸이 있다. 고른 뒤에는 단건이면 파일 줄 안에 `바꾸기`가, 다건이면
 * 라벨 줄 끝에 `추가`가 있다. 읽기 전용이면 버튼을 두지 않는다.
 */
export function MediaField({
	label,
	error,
	help,
	value,
	many = false,
	disabled = false,
	source,
	onChange,
}: MediaFieldProps) {
	const m = useMessages();
	const pickMedia = usePickMedia();
	const ids = mediaIdsOf(value, many);
	const addButton = useRef<HTMLButtonElement>(null);
	const rows = useRef<HTMLDivElement>(null);
	const pickedFromEmpty = useRef(false);
	const isEmpty = ids.length === 0;
	// 빈 칸에서 고르면 누른 버튼이 사라져, 피커가 초점을 돌려줄 곳이 없다. 새로 선 `추가`나 `바꾸기`로 옮긴다.
	useEffect(() => {
		if (isEmpty || !pickedFromEmpty.current) return;
		pickedFromEmpty.current = false;
		(addButton.current ?? rows.current?.querySelector("button"))?.focus();
	}, [isEmpty]);

	function removeId(id: string) {
		const rest = ids.filter((each) => each !== id);
		onChange(many && rest.length > 0 ? rest : undefined);
	}

	function openPicker() {
		pickMedia({
			many,
			onPick: (items) => {
				const added = items.map((item) => item.id);
				pickedFromEmpty.current = isEmpty;
				onChange(many ? mergeMediaIds(ids, added) : added[0]);
			},
		});
	}

	const add =
		many && !disabled && !isEmpty ? (
			<Button ref={addButton} variant="quiet" size="2xs" onClick={openPicker}>
				{m.editor.panel.addTag}
			</Button>
		) : undefined;
	return (
		<Field label={label} htmlLabel={false} error={error} help={help} trail={add} source={source}>
			{isEmpty ? (
				<FileSlot
					label={disabled ? m.editor.panel.noMedia : m.editor.panel.pickMedia}
					onPick={disabled ? undefined : openPicker}
					invalid={Boolean(error)}
				/>
			) : (
				<div ref={rows} className="flex flex-col gap-2">
					{ids.map((id) => (
						<MediaFieldRow
							key={id}
							id={id}
							onReplace={many || disabled ? undefined : openPicker}
							onRemove={disabled ? undefined : () => removeId(id)}
						/>
					))}
				</div>
			)}
		</Field>
	);
}

/** 폼 미리보기의 `media` 칸. 파일을 읽거나 고르는 일이 없어 미디어 작업 공간(`MediaWorkspace`) 밖에서도 선다. */
export function MediaFieldPreview({ label, help, source }: Pick<MediaFieldProps, "label" | "help" | "source">) {
	const m = useMessages();
	return (
		<Field label={label} htmlLabel={false} help={help} source={source}>
			<FileSlot label={m.editor.panel.pickMedia} />
		</Field>
	);
}
