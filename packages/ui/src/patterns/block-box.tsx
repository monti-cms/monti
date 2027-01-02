import type { ComponentProps, ReactNode } from "react";
import { useUiMessages } from "../lib/i18n.tsx";
import { type DragSizeProps, useDragSize } from "../lib/use-drag-size.ts";
import { focusRing } from "../lib/utils.ts";

/** 블록의 너비. px이거나 글 칸에서 차지하는 비율이고, 글 칸보다 넓어지지는 않는다. */
export type BlockWidth = `${number}px` | `${number}%`;

export interface BlockBoxProps extends Omit<ComponentProps<"div">, "className" | "style"> {
	/** 본문에서 통째로 고른 블록. 2px 선을 두른다. */
	selected?: boolean;
	/** 누르면 고를 수 있는 블록. 가리키면 1px 선으로 알린다. */
	pointable?: boolean;
	/** 담긴 것의 모서리. 이미지 · 코드는 `block`, 한 줄짜리 카드는 `control`. */
	corner?: "block" | "control";
	/** 바탕 면과 기본 테두리. 카드처럼 제 바탕과 1px 테두리가 필요할 때 준다. 생략하면 투명하고 선도 없다. */
	surface?: "fill" | "block";
	/** 너비가 따로 있는 블록(이미지). 없으면 글 칸을 채운다. 왼쪽 · 가운데 · 오른쪽 정렬은 감싼 줄(`flex justify-*`)이 맡는다. */
	width?: BlockWidth;
	/** 크기를 바꾸는 동안 보일 지금 크기(`420 × 280`, `65%`). 주는 동안만 아래 가운데에 뜬다. */
	measure?: string;
	children: ReactNode;
}

/**
 * 이미지 · 코드 · 임베드 · 파일처럼 통째로 고르는 블록의 틀. 스스로 면이나 여백을 두지 않아 본문이 먼저 보이고, 가리키거나 고를 때만
 * 선을 두른다. 선은 이 블록 것만이다: 안에 든 다른 블록은 제 선을 따로 그린다.
 */
export function BlockBox({
	selected = false,
	pointable = false,
	corner = "block",
	surface,
	width,
	measure,
	children,
	...props
}: BlockBoxProps) {
	const radius = corner === "block" ? "rounded-block" : "rounded-control";
	const surfaceClass = surface === "fill" ? "bg-fill" : surface === "block" ? "bg-block" : undefined;
	return (
		<div
			data-slot="block-box"
			data-selected={selected || undefined}
			data-pointable={pointable || undefined}
			data-surface={surface}
			className={`relative w-full max-w-full outline-none ${surfaceClass ? `overflow-hidden ${surfaceClass} ${radius} data-[popup-open]:not-data-[selected]:ring-2 data-[popup-open]:not-data-[selected]:ring-primary/20` : ""}`}
			style={width ? { width } : undefined}
			{...props}
		>
			{children}
			<div
				data-slot="block-box-line"
				aria-hidden="true"
				className={`pointer-events-none absolute inset-0 [:focus-visible>&]:ring-2 [:focus-visible>&]:ring-focus [[data-pointable]:not([data-selected]):not([data-surface]):hover>&]:ring-1 [[data-pointable]:not([data-selected]):not([data-surface]):hover>&]:ring-line-strong [[data-selected]:not([data-surface])>&]:ring-2 [[data-selected]:not([data-surface])>&]:ring-primary [[data-surface]:not([data-selected])>&]:inset-ring-1 [[data-surface]:not([data-selected])>&]:inset-ring-line [[data-surface][data-pointable]:not([data-selected]):hover>&]:inset-ring-1 [[data-surface][data-pointable]:not([data-selected]):hover>&]:inset-ring-line-strong [[data-surface][data-popup-open]:not([data-selected])>&]:inset-ring-1 [[data-surface][data-popup-open]:not([data-selected])>&]:inset-ring-primary [[data-surface][data-selected]>&]:inset-ring-2 [[data-surface][data-selected]>&]:inset-ring-primary ${radius}`}
			/>
			{measure ? (
				// 크기는 끄는 손잡이가 화면 읽기 프로그램에 알리므로 여기서는 숨긴다.
				<span
					data-slot="block-box-measure"
					data-monti-inverse=""
					aria-hidden="true"
					className="pointer-events-none absolute bottom-2 left-1/2 z-10 inline-flex h-6 -translate-x-1/2 items-center whitespace-nowrap rounded-control px-2 font-sans text-type-label tabular-nums"
				>
					{measure}
				</span>
			) : null}
		</div>
	);
}

export type BlockCorner = "nw" | "ne" | "sw" | "se";

export interface ResizeCornerProps extends DragSizeProps {
	corner: BlockCorner;
	/** 가운데 정렬한 블록이면 양쪽으로 함께 자란다. 포인터를 따라가도록 움직인 거리의 두 배로 바꾼다. */
	centered?: boolean;
	/** 손잡이 이름. */
	label?: string;
	/** 화면 읽기 프로그램이 읽을 지금 크기. `BlockBox`의 `measure`와 같은 글. */
	valueText?: string;
}

/** 24px 누름 영역의 가운데가 둥근 모서리의 굽은 곳(모서리에서 안쪽 4px)에 온다. */
const CORNER_PLACE: Record<BlockCorner, string> = {
	nw: "-top-2 -left-2 cursor-nwse-resize",
	ne: "-top-2 -right-2 cursor-nesw-resize",
	sw: "-bottom-2 -left-2 cursor-nesw-resize",
	se: "-right-2 -bottom-2 cursor-nwse-resize",
};

/**
 * 고른 이미지의 모서리 손잡이. 끌면 너비가 바뀌고 높이는 비율대로 따라온다. `BlockBox` 안에 두고, 움직일 수 있는 쪽에만 놓는다:
 * 왼쪽 정렬은 `ne` · `se`, 오른쪽 정렬은 `nw` · `sw`, 가운데 정렬은 넷 다.
 * 글쇠는 아래쪽 손잡이만 받는다(←→ 16px씩, Home · End는 끝까지). 같은 일을 하는 위쪽까지 초점이 서면 한 이미지에서 두 번씩 멈춘다.
 */
export function ResizeCorner(inputProps: ResizeCornerProps) {
	const uiText = useUiMessages();
	const { corner, centered = false, label = uiText.resize, valueText, ...size } = inputProps;

	const { dragging, handlers } = useDragSize(size, (corner.endsWith("w") ? -1 : 1) * (centered ? 2 : 1));
	const pointerOnly = corner.startsWith("n");
	return (
		<div
			{...(pointerOnly
				? { "aria-hidden": true }
				: {
						role: "slider",
						tabIndex: 0,
						"aria-label": label,
						"aria-valuenow": Math.round(size.value),
						"aria-valuemin": size.min,
						"aria-valuemax": size.max,
						"aria-valuetext": valueText,
					})}
			data-slot="resize-corner"
			data-corner={corner}
			data-dragging={dragging || undefined}
			contentEditable={false}
			className={`absolute z-20 flex size-6 touch-none select-none items-center justify-center rounded-full outline-none ${focusRing} ${CORNER_PLACE[corner]}`}
			{...handlers}
		>
			<span
				aria-hidden="true"
				className="pointer-events-none size-3 rounded-full border-2 border-primary bg-block [[data-dragging]>&]:bg-primary"
			/>
		</div>
	);
}

export interface BlockBarPlaceProps {
	/**
	 * `inset-top-right`는 블록 안 오른쪽 위에 겹친다(이미지 · 임베드): 앞 문단과의 사이를 벌리지 않는다. 막대보다 낮은 블록에서는 세로 가운데다.
	 * `inset-bottom-right`는 그 아래쪽 짝이다: 첫 줄이 막대 자리까지 찬 글 블록에 쓴다.
	 * `above`는 블록 위 오른쪽에 선다: 안에 겹치면 제 글을 가리는 블록(코드 · 파일)이나 막대보다 작은 이미지에 쓴다.
	 * 자리를 따로 비우지 않으므로 고른 동안 앞 문단의 오른쪽 끝에 겹칠 수 있다.
	 */
	placement?: "above" | "inset-top-right" | "inset-bottom-right";
	/** `above`일 때 맞출 블록의 쪽. 막대보다 좁은 이미지에서 막대가 글 칸 밖으로 나가지 않게 이미지 정렬과 같은 쪽을 준다. */
	align?: "left" | "center" | "right";
	/** `FloatingBar` 하나. */
	children: ReactNode;
}

const ABOVE = { left: "left-0", center: "left-1/2 -translate-x-1/2", right: "right-0" };

/** 가장자리에서 8px 안쪽. 막대(36px)보다 낮은 블록에서는 위아래로 똑같이 비어져 나와 앞뒤 블록을 덮지 않는다. */
const INSET = {
	"inset-top-right": "right-2 top-[min(0.5rem,calc(50%-1.125rem))]",
	"inset-bottom-right": "right-2 bottom-[min(0.5rem,calc(50%-1.125rem))]",
};

/** 고른 블록의 막대가 서는 자리. `BlockBox` 안에 둔다. */
export function BlockBarPlace({ placement = "inset-top-right", align = "right", children }: BlockBarPlaceProps) {
	return (
		<div
			data-slot="block-bar-place"
			data-placement={placement}
			contentEditable={false}
			className={`absolute z-10 ${placement === "above" ? `bottom-full pb-2 ${ABOVE[align]}` : INSET[placement]}`}
		>
			{children}
		</div>
	);
}

export interface BlockImageProps {
	src: string;
	/** 대체 텍스트. 꾸밈 그림이면 빈 글자. */
	alt: string;
}

/** 본문 그림 블록의 그림. `BlockBox corner="block"` 안을 폭 가득 채우고 같은 모서리로 잘린다. 본문 끌기와 섞이지 않게 그림 끌기는 막는다. */
export function BlockImage({ src, alt }: BlockImageProps) {
	return (
		<img data-slot="block-image" src={src} alt={alt} draggable={false} className="block h-auto w-full rounded-block" />
	);
}
