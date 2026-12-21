import { isSafeUrl } from "@monti-cms/render";
import {
	BlockBarPlace,
	BlockBox,
	Field,
	FileBlockCard,
	FloatingBar,
	FloatingBarButton,
	FloatingBarSeparator,
	Icon,
	Input,
	Popover,
} from "@monti-cms/ui";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { ArrowLeftRight, Settings, Trash2 } from "lucide-react";
import { mediaMetaText } from "../../../../entities/media/model/media-file.ts";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { useMediaBlock } from "./media-block.ts";
import { useComposedField } from "./use-composed-field.ts";

/** 파일 설정의 표시 이름 칸. */
function NameField({ label, onLabel }: { label: string; onLabel: (label: string) => void }) {
	const m = useMessages().editor.file;
	const field = useComposedField(label, onLabel);
	return (
		<Field label={m.name}>
			<Input {...field} />
		</Field>
	);
}

/** 고른 파일의 막대. */
function FileBar({
	label,
	onLabel,
	onReplace,
	onRemove,
}: {
	label: string;
	onLabel: (label: string) => void;
	onReplace: () => void;
	onRemove: () => void;
}) {
	const m = useMessages().editor.file;
	return (
		<FloatingBar label={m.label}>
			<FloatingBarButton label={m.replace} onClick={onReplace}>
				<Icon icon={ArrowLeftRight} />
			</FloatingBarButton>
			<FloatingBarButton
				label={m.settings}
				trigger={(button) => (
					<Popover trigger={button} title={m.settings} size="md">
						<NameField label={label} onLabel={onLabel} />
					</Popover>
				)}
			>
				<Icon icon={Settings} />
			</FloatingBarButton>
			<FloatingBarSeparator />
			<FloatingBarButton label={m.remove} tone="danger" onClick={onRemove}>
				<Icon icon={Trash2} />
			</FloatingBarButton>
		</FloatingBar>
	);
}

/** 본문 파일 한 줄. 이름은 적어 둔 표시 이름 → 파일 이름 → 안전한 주소 순이다. 읽기 전용이면 안전한 주소일 때 누르면 새 창으로 연다. */
export function FileView({ editor, node, getPos, selected }: ReactNodeViewProps) {
	const m = useMessages();
	const block = useMediaBlock("file", { editor, node, getPos });
	const label = typeof node.attrs.label === "string" ? node.attrs.label : "";
	const meta = block.item ? mediaMetaText(block.item) : null;
	const card = (
		<FileBlockCard
			name={label.trim() || block.item?.filename || block.url || m.editor.file.label}
			meta={block.problem ?? (block.loading ? m.list.loading : meta)}
			tone={block.problem ? "danger" : undefined}
		/>
	);
	const rawUrl = block.item?.url ?? (typeof node.attrs.url === "string" ? node.attrs.url : "");
	return (
		<NodeViewWrapper data-monti-file="" data-block-id={node.attrs.blockId ?? undefined}>
			<BlockBox corner="control" pointable selected={selected} onPointerDown={block.select}>
				{block.readOnly && isSafeUrl(rawUrl) ? (
					<a
						href={rawUrl}
						target="_blank"
						rel="noopener noreferrer"
						download={block.item?.filename ?? true}
						className="block rounded-control text-inherit no-underline"
					>
						{card}
					</a>
				) : (
					card
				)}
				{selected && !block.readOnly ? (
					<BlockBarPlace placement="above">
						<FileBar
							label={label}
							onLabel={(next) => block.type("label", next)}
							onReplace={block.replace}
							onRemove={block.remove}
						/>
					</BlockBarPlace>
				) : null}
			</BlockBox>
		</NodeViewWrapper>
	);
}
