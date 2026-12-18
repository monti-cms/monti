// 블록 손잡이 스토리의 움직이는 예시. 부품 코드는 이 파일을 가져오지 않는다.

import { Check, Copy, Repeat, Trash2 } from "lucide-react";
import { type PointerEvent, type ReactElement, useRef, useState } from "react";
import { Icon, Menu, MenuItem, MenuSeparator, Submenu } from "../foundation.ts";
import { type Anchor, Anchored } from "../patterns/anchored.tsx";
import { BlockHandle, DropLine, HeldBlock } from "../patterns/block-handle.tsx";
import { COMMANDS, newId, Paper, PROSE } from "./editor-demo.tsx";

interface DemoBlock {
	id: string;
	kind: string;
	text: string;
}

export const BLOCKS: DemoBlock[] = [
	{ id: "a", kind: "제목 2", text: "봄에 다시 걷는 길" },
	{
		id: "b",
		kind: "문단",
		text: "아침 일곱 시, 역 앞 빵집에 불이 켜진다. 걷기로 한 길은 강을 따라 북쪽으로 난 오래된 둑길이고, 해가 들기 전까지는 아무도 없다.",
	},
	{ id: "c", kind: "문단", text: "둑길 끝에는 작은 정류장이 있다." },
	{ id: "d", kind: "인용", text: "길은 걸을 때마다 조금씩 다른 이야기를 한다." },
];

interface Held {
	id: string;
	x: number;
	y: number;
	/** 놓으면 들어갈 차례(빠지기 전 목록에서 센다). */
	to: number;
}

const HEADINGS: Record<string, string> = {
	"제목 1": "text-3xl leading-10",
	"제목 2": "text-xl leading-7",
	"제목 3": "text-lg leading-7",
};

/** 글머리가 앞에 서는 블록. */
const MARKERS: Record<string, string> = { 목록: "•", "번호 목록": "1.", "할 일 목록": "☐" };

function BlockText({ block: { kind, text } }: { block: DemoBlock }) {
	if (HEADINGS[kind]) return <h2 className={`m-0 font-bold ${HEADINGS[kind]}`}>{text}</h2>;
	if (kind === "인용")
		return <blockquote className={`${PROSE} border-line border-s-2 ps-4 text-ink-soft`}>{text}</blockquote>;
	if (kind === "코드 블록")
		return (
			<pre className="m-0 whitespace-pre-wrap rounded-block bg-fill px-4 py-3 font-mono text-type-control">{text}</pre>
		);
	return (
		<p className={`${PROSE} flex gap-2`}>
			{MARKERS[kind] ? <span aria-hidden="true">{MARKERS[kind]}</span> : null}
			<span>{text}</span>
		</p>
	);
}

/** 블록 손잡이가 맞출 상자. 두 줄 넘게 높은 블록은 첫 줄이다. */
function firstLineOf(block: HTMLElement | undefined): Anchor | null {
	if (!block) return null;
	const spot = () => {
		const { left, top, width, height } = block.getBoundingClientRect();
		const text = block.firstElementChild ?? block;
		const line = Number.parseFloat(getComputedStyle(text).lineHeight) || height;
		return { left, top, width, height: height < line * 2 ? height : line };
	};
	return { spot, context: block };
}

/** 글을 그대로 두고 서로 바꿀 수 있는 블록. 구분선 · 이미지 · 표처럼 글이 없거나 모양이 다른 것은 넣지 않는다. */
const TEXT_KINDS = ["문단", "제목 1", "제목 2", "제목 3", "목록", "번호 목록", "할 일 목록", "인용", "코드 블록"];

interface GripMenuProps {
	grip: ReactElement;
	/** 지금 블록의 종류. 전환 목록에서 체크가 붙는다. */
	kind: string | undefined;
	onTurnInto: (kind: string) => void;
	onCopy: () => void;
	onRemove: () => void;
}

function GripMenu({ grip, kind, onTurnInto, onCopy, onRemove }: GripMenuProps) {
	return (
		<Menu trigger={grip}>
			<Submenu
				label={
					<>
						<Icon icon={Repeat} />
						전환
					</>
				}
			>
				{COMMANDS.filter((command) => TEXT_KINDS.includes(command.label)).map(({ label, icon }) => (
					<MenuItem
						key={label}
						aria-current={label === kind || undefined}
						trail={label === kind ? <Icon icon={Check} /> : undefined}
						onClick={() => onTurnInto(label)}
					>
						<Icon icon={icon} />
						{label}
					</MenuItem>
				))}
			</Submenu>
			<MenuItem onClick={onCopy}>
				<Icon icon={Copy} />
				복제
			</MenuItem>
			<MenuSeparator />
			<MenuItem danger onClick={onRemove}>
				<Icon icon={Trash2} />
				지우기
			</MenuItem>
		</Menu>
	);
}

export function BlockHandleDemo() {
	const [blocks, setBlocks] = useState(BLOCKS);
	const [over, setOver] = useState("b");
	const [held, setHeld] = useState<Held | null>(null);
	const [list, setList] = useState<HTMLDivElement | null>(null);
	const nodes = useRef(new Map<string, HTMLDivElement>());
	const activeId = held?.id ?? over;
	const at = blocks.findIndex((block) => block.id === activeId);
	const holding = blocks.find((block) => block.id === held?.id);

	const startDrag = (event: PointerEvent) => {
		const from = { x: event.clientX, y: event.clientY };
		const id = over;
		let last: Held | null = null;
		const move = ({ clientX: x, clientY: y }: globalThis.PointerEvent) => {
			if (!last && Math.hypot(x - from.x, y - from.y) < 4) return;
			const rects = [...(list?.children ?? [])].map((el) => el.getBoundingClientRect());
			const to = rects.filter((rect) => y > rect.top + rect.height / 2).length;
			last = { id, x, y, to };
			setHeld(last);
		};
		const drop = () => {
			window.removeEventListener("pointermove", move);
			if (!last) return;
			const { to } = last;
			setHeld(null);
			setBlocks((was) => {
				const moving = was.find((block) => block.id === id);
				if (!moving) return was;
				return [
					...was.slice(0, to).filter((block) => block.id !== id),
					moving,
					...was.slice(to).filter((block) => block.id !== id),
				];
			});
		};
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", drop, { once: true });
	};

	const dropSpot = () => {
		const column = list?.getBoundingClientRect() ?? new DOMRect();
		const next = held && list?.children[held.to]?.getBoundingClientRect();
		// 블록 사이 12px의 가운데에 2px 선을 놓는다.
		const top = next ? next.top - 7 : column.bottom + 5;
		return { left: column.left, top, width: column.width, height: 2 };
	};

	return (
		<Paper label="문단을 가리키면 손잡이가 따라오고, 손잡이를 끌면 블록이 옮겨져요">
			<div ref={setList} className="flex flex-col gap-3">
				{blocks.map((block) => (
					<div
						key={block.id}
						ref={(el) => {
							if (el) nodes.current.set(block.id, el);
							else nodes.current.delete(block.id);
						}}
						data-block={block.id}
						onPointerEnter={() => {
							if (!held) setOver(block.id);
						}}
						className={held?.id === block.id ? "opacity-40" : ""}
					>
						<BlockText block={block} />
					</div>
				))}
			</div>
			<Anchored anchor={list && firstLineOf(nodes.current.get(activeId))} place="block-left">
				<BlockHandle
					active={held !== null}
					onAdd={() => {
						setBlocks((was) => was.toSpliced(at + 1, 0, { id: newId(), kind: "문단", text: "새 문단" }));
					}}
					onGripPointerDown={startDrag}
					gripTrigger={(grip) => (
						<GripMenu
							grip={grip}
							kind={blocks[at]?.kind}
							onTurnInto={(kind) =>
								setBlocks((was) => was.map((block) => (block.id === over ? { ...block, kind } : block)))
							}
							onCopy={() =>
								setBlocks((was) => {
									const source = was[at];
									return source ? was.toSpliced(at + 1, 0, { ...source, id: newId() }) : was;
								})
							}
							onRemove={() => setBlocks((was) => was.filter((block) => block.id !== over))}
						/>
					)}
				/>
			</Anchored>
			{held && holding ? (
				<>
					<Anchored anchor={{ spot: dropSpot, context: list ?? undefined }} place="over-box">
						<DropLine />
					</Anchored>
					<Anchored anchor={{ spot: () => ({ left: held.x + 12, top: held.y + 6 }) }} place="below-start">
						<HeldBlock kind={holding.kind} text={holding.text} />
					</Anchored>
				</>
			) : null}
		</Paper>
	);
}
