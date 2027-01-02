import {
	createContext,
	type MouseEvent,
	type ReactNode,
	useContext,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn } from "../lib/utils.ts";

// 초점은 본문이나 입력칸에 둔 채 글쇠로 고르는 목록(슬래시 메뉴 · 링크할 글 찾기).
// 고른 줄과 글쇠는 쓰는 쪽이 맡고, 여기서는 모양과 고른 줄 따라 스크롤하기만 맡는다.

const EmptyContext = createContext<((empty: boolean) => void) | null>(null);

export interface CommandListProps {
	/** 목록의 접근성 이름(`블록 넣기`). */
	label: string;
	/** 초점이 있는 칸의 `aria-controls`가 가리킬 id. 고른 줄은 `aria-activedescendant`로 그 줄의 `id`를 가리킨다. */
	id?: string;
	/** 목록 위에 붙는 찾기 칸(`Input role="combobox"`). 목록이 스크롤해도 제자리에 남는다. */
	search?: ReactNode;
	/** `CommandListGroup` · `CommandListItem`, 맞는 것이 없으면 `CommandListEmpty`. */
	children: ReactNode;
}

/** 떠 있는 명령 목록. 길면 안에서 스크롤하고, 창의 남은 높이보다 커지지 않는다. `Anchored place="below-start"`에 담는다. */
export function CommandList({ label, id, search, children }: CommandListProps) {
	const [empty, setEmpty] = useState(false);
	return (
		<EmptyContext value={setEmpty}>
			<div
				data-slot="command-list"
				data-monti-surface="popover"
				className="w-72 max-w-full overflow-hidden rounded-around-1.5 bg-popover font-sans text-ink text-type-menu shadow-float"
			>
				{search ? (
					<div data-slot="command-list-search" className="border-line-soft border-b p-1.5">
						{search}
					</div>
				) : null}
				{/* 줄이 하나도 없으면 고르기 목록이 아니다. */}
				<div
					id={id}
					{...(empty ? null : { role: "listbox", "aria-label": label })}
					className="max-h-[min(20.5rem,var(--available-height,100dvh))] overflow-y-auto overscroll-contain p-1.5"
				>
					{children}
				</div>
			</div>
		</EmptyContext>
	);
}

export interface CommandListGroupProps {
	/** 묶음 머리(`기본`, `미디어`, `고급`). */
	heading: string;
	children: ReactNode;
}

export function CommandListGroup({ heading, children }: CommandListGroupProps) {
	const id = useId();
	return (
		<fieldset data-slot="command-list-group" aria-labelledby={id} className="m-0 min-w-0 border-0 p-0 not-first:pt-2">
			<div
				id={id}
				data-slot="command-list-heading"
				className="flex h-6.5 select-none items-center px-2.5 font-normal text-ink-soft text-type-caption"
			>
				{heading}
			</div>
			{children}
		</fieldset>
	);
}

export interface CommandListItemProps {
	/** `aria-activedescendant`가 가리킬 id. */
	id?: string;
	/** 아이콘(`<Icon icon={Heading2} />`). */
	icon?: ReactNode;
	label: ReactNode;
	/** 같은 일을 하는 마크다운 글자(`##`, `-`). 한 줄 설명은 쓰지 않는다. */
	hint?: string;
	/** 지금 고른 줄. 바뀌면 보이는 곳까지 목록이 따라 스크롤한다. */
	active?: boolean;
	onSelect: () => void;
	/** 포인터가 이 줄 위에서 움직였다. 쓰는 쪽이 이 줄을 고른 줄로 바꾼다. */
	onHover?: () => void;
}

export function CommandListItem({ id, icon, label, hint, active = false, onSelect, onHover }: CommandListItemProps) {
	const item = useRef<HTMLButtonElement | null>(null);
	const pointed = useRef(false);
	useLayoutEffect(() => {
		// 포인터로 고른 줄은 이미 보인다. 그때도 스크롤하면 줄이 포인터 밑에서 달아난다.
		if (active && !pointed.current) item.current?.scrollIntoView({ block: "nearest" });
		pointed.current = false;
	}, [active]);
	const choose = (event: MouseEvent) => {
		event.preventDefault();
		onSelect();
	};
	return (
		<button
			ref={item}
			id={id}
			type="button"
			role="option"
			aria-selected={active}
			tabIndex={-1}
			data-slot="command-list-item"
			data-highlighted={active || undefined}
			onMouseDown={(event) => event.preventDefault()}
			onClick={choose}
			// 들어옴(enter)이 아니라 움직임만 센다: 글쇠로 스크롤할 때 멈춰 있는 포인터 밑의 줄이 고른 줄을 빼앗지 않는다.
			onPointerMove={() => {
				if (active || !onHover) return;
				pointed.current = true;
				onHover();
			}}
			className={cn(
				// 덮개는 고른 줄에만 단다. 글쇠로 옮기는 동안 멈춰 있는 포인터 밑의 줄까지 밝아지면 무엇을 고른 것인지 헷갈린다.
				(active || !onHover) && "state-layer",
				"flex h-8.5 w-full cursor-pointer select-none scroll-my-1.5 items-center rounded-control border-0 bg-transparent px-label-2.5 text-start outline-none [[data-slot=command-list-heading]+&]:scroll-mt-10",
				"[&>svg:not([class*='size-'])]:size-4 [&>svg]:pointer-events-none [&>svg]:shrink-0 [&>svg]:text-ink-soft data-highlighted:[&>svg]:text-ink",
			)}
		>
			{icon}
			<span className="min-w-0 flex-1 truncate">{label}</span>
			{hint ? (
				<span
					data-slot="command-list-hint"
					aria-hidden="true"
					className="flex-none font-mono text-ink-soft text-type-caption"
				>
					{hint}
				</span>
			) : null}
		</button>
	);
}

/** 맞는 명령이 없을 때의 한 줄. 화면 읽기 프로그램에도 알린다. */
export function CommandListEmpty(inputProps: { children?: ReactNode }) {
	const uiText = useUiMessages();
	const { children = uiText.noMatchingBlocks } = inputProps;

	const setEmpty = useContext(EmptyContext);
	useLayoutEffect(() => {
		setEmpty?.(true);
		return () => setEmpty?.(false);
	}, [setEmpty]);
	return (
		<p role="status" data-slot="command-list-empty" className="m-0 flex h-8.5 items-center px-2.5 text-ink-soft">
			{children}
		</p>
	);
}
