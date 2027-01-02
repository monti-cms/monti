import {
	BlockBarPlace,
	BlockBox,
	type BlockCorner,
	BlockImage,
	type BlockWidth,
	FileBlockCard,
	Icon,
	ResizeCorner,
	Skeleton,
	Textarea,
} from "@monti-cms/ui";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { ImageOff } from "lucide-react";
import { useState } from "react";
import { useMessages } from "../../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../../shared/lib/keyboard.ts";
import { type ImageAlign, ImageBar } from "./image-bar.tsx";
import { useMediaBlock } from "./media-block.ts";
import { useComposedField } from "./use-composed-field.ts";
import { useWidth } from "./use-table-box.ts";

const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" };
const CAPTION = { left: "text-start", center: "text-center", right: "text-end" };
/** 정렬마다 움직일 수 있는 모서리. */
const CORNERS: Record<ImageAlign, BlockCorner[]> = {
	left: ["ne", "se"],
	center: ["nw", "ne", "sw", "se"],
	right: ["nw", "sw"],
};

const MIN_WIDTH = 96;
/** 막대와 양옆 여백이 들어가는 이미지 너비. 이보다 좁으면 막대가 이미지 위로 나간다. */
const BAR_ROOM = 260;

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

/** 정렬을 정하지 않은 이미지는 사이트에서 왼쪽에 붙으므로 여기서도 그렇게 보인다. */
function alignOf(value: unknown): ImageAlign {
	return value === "center" || value === "right" ? value : "left";
}

/** 저장된 비율. 없거나 쓸 수 없는 값이면 글 칸을 채운다. */
function percentOf(value: unknown): number {
	return typeof value === "number" && value >= 1 && value <= 100 ? value : 100;
}

/** 모서리 손잡이들. 끄는 동안의 비율은 위에서 미리 보이고, 놓으면 저장한다. */
function ImageCorners({
	align,
	percent,
	column,
	onResize,
	onCancel,
}: {
	align: ImageAlign;
	percent: number;
	column: number;
	onResize: (percent: number, done: boolean) => void;
	onCancel: () => void;
}) {
	const m = useMessages().editor.image;
	const min = Math.min(MIN_WIDTH, column);
	return CORNERS[align].map((corner) => (
		<ResizeCorner
			key={corner}
			corner={corner}
			centered={align === "center"}
			label={corner === "sw" ? m.resizeLeft : m.resizeRight}
			value={(percent / 100) * column}
			min={min}
			max={column}
			valueText={`${percent}%`}
			onCancel={onCancel}
			onChange={(width, done) => onResize(Math.min(100, Math.max(1, Math.round((width / column) * 100))), done)}
		/>
	));
}

/** 본문 이미지. 고르면 막대와 모서리 손잡이가 서고, 설명은 이미지 아래에 바로 쓴다. */
export function ImageView({ editor, node, getPos, selected }: ReactNodeViewProps) {
	const m = useMessages();
	const block = useMediaBlock("image", { editor, node, getPos });
	const [row, setRow] = useState<HTMLElement | null>(null);
	const column = useWidth(row);
	const [dragged, setDragged] = useState<number | null>(null);
	const align = alignOf(node.attrs.align);
	const alt = textOf(node.attrs.alt);
	const caption = textOf(node.attrs.caption);
	// 설명은 한 줄 글이다. 줄바꿈은 받지 않는다.
	const captionField = useComposedField(caption, (next) => block.type("caption", next.replaceAll("\n", " ")));
	const decorative = node.attrs.decorative === true;
	const percent = dragged ?? percentOf(node.attrs.widthPercent);
	const drawn = block.url !== undefined;
	const active = selected && block.touched;
	const width: BlockWidth | undefined = drawn && percent < 100 ? `${percent}%` : undefined;
	const bar = (
		<ImageBar
			align={align}
			alt={alt}
			decorative={decorative}
			readOnly={block.readOnly}
			onChange={block.set}
			onAlt={(next) => block.type("alt", next)}
			onReplace={block.replace}
			onRemove={block.remove}
		/>
	);
	return (
		<NodeViewWrapper as="figure" data-monti-image="" data-block-id={node.attrs.blockId ?? undefined}>
			<div ref={setRow} className={`flex ${JUSTIFY[align]}`}>
				<BlockBox
					width={width}
					corner={drawn ? "block" : "control"}
					measure={dragged === null ? undefined : `${dragged}%`}
					pointable
					selected={active}
					onPointerDown={block.select}
				>
					{block.url !== undefined ? (
						<BlockImage src={block.url} alt={decorative ? "" : alt} />
					) : block.loading ? (
						<div className="h-60">
							<Skeleton corner="block" />
						</div>
					) : (
						<FileBlockCard
							name={caption || alt || m.editor.image.label}
							meta={block.problem}
							tone="danger"
							icon={<Icon icon={ImageOff} />}
						/>
					)}
					{active && dragged === null ? (
						<BlockBarPlace
							placement={drawn && (percent / 100) * column >= BAR_ROOM ? "inset-top-right" : "above"}
							align={drawn ? align : "right"}
						>
							{bar}
						</BlockBarPlace>
					) : null}
					{active && drawn && !block.readOnly && column > 0 ? (
						<ImageCorners
							align={align}
							percent={percent}
							column={column}
							onCancel={() => setDragged(null)}
							onResize={(next, done) => {
								setDragged(done ? null : next);
								if (done) block.set({ widthPercent: next });
							}}
						/>
					) : null}
				</BlockBox>
			</div>
			{block.readOnly && caption === "" ? null : (
				<figcaption className={`ma-caption mt-2 ${CAPTION[align]}`}>
					<Textarea
						variant="caption"
						rows={1}
						readOnly={block.readOnly}
						aria-label={m.editor.image.caption}
						placeholder={m.editor.image.captionPlaceholder}
						{...captionField}
						// 설명을 쓰는 이미지가 고른 블록이다. 앞서 고른 다른 블록이 고른 모습으로 남지 않는다.
						onFocus={block.readOnly ? undefined : block.select}
						onKeyDown={(event) => {
							if (isComposingKey(event)) return;
							if (event.key !== "Enter" || block.readOnly) return;
							event.preventDefault();
							block.writeBelow();
						}}
					/>
				</figcaption>
			)}
		</NodeViewWrapper>
	);
}
