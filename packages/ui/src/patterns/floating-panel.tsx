import { X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from "react";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { Button, Icon } from "../foundation.ts";
import { isComposingKey } from "../lib/keyboard.ts";
import { type Surface, SurfaceProvider } from "../lib/surface.tsx";

const WIDTH = { sm: "w-72", md: "w-85" } as const;

export interface FloatingPanelProps {
	/** 머리 줄 왼쪽(제목 앞)에 서는 단추(뒤로 가기 등). */
	leadingAction?: ReactNode;
	title?: ReactNode;
	/** 머리 줄 오른쪽(닫기 앞)에 서는 버튼들. */
	headerActions?: ReactNode;
	/** 닫기 버튼을 눌렀을 때. 없으면 버튼을 두지 않는다. */
	onClose?: () => void;
	closeLabel?: string;
	/** 맨 아래 칸(보내기 입력칸 · 적용 버튼). 구분선 아래에 붙는다. */
	footer?: ReactNode;
	/** 너비. sm 288px · md 340px(글 설정 · 파일 상세 · Monti 창). */
	width?: keyof typeof WIDTH;
	/**
	 * 본문 스크롤. `auto`는 본문이 안쪽 여백을 두고 제 안에서 스크롤한다. `none`은 여백도 스크롤도 두지 않아
	 * 대화 칸(ChatThread)처럼 스스로 스크롤하는 내용이 본문을 다 채운다(스크롤 막대가 겹치지 않는다).
	 */
	scroll?: "auto" | "none";
	/**
	 * 표면 형태.
	 * `inset`(기본)은 인셋 라운드 보조 섹션(글 설정 · 상세 패널), `floating`은 화면 구석에 그림자와 함께 뜨는 창(AI 채팅)이다.
	 */
	surface?: "inset" | "floating";
	/**
	 * 높이. `fill`(기본)은 감싼 칸의 높이를 다 채운다(글 설정 · 상세 패널 · Monti 창).
	 * `auto`는 내용 높이로 서고 감싼 칸 높이를 넘으면 본문이 제 안에서 스크롤한다(상태 줄 단추의 팝업).
	 */
	height?: "fill" | "auto";
	/**
	 * 본문의 바탕. `ground`(기본)는 판과 같은 바탕이다. `paper`는 본문만 흰 종이(`block`)로 세우고 바닥 칸에도 구분선을 그어,
	 * 읽는 글을 머리 · 바닥의 단추와 나눈다.
	 */
	body?: "ground" | "paper";
	/** 서면 초점을 받고, 안에서 Escape를 누르면 `onClose`를 부른다. 목록에서 연 상세 패널처럼 키보드로 드나드는 패널에 쓴다. */
	takesFocus?: boolean;
	children: ReactNode;
}

/**
 * 편집·미디어 화면 옆에 서는 둥근 패널: 속성 패널(흰 판)과 Monti 창(틀 바탕 · 떠 있는 그림자)이 쓴다.
 */
export function FloatingPanel({
	leadingAction,
	title,
	headerActions,
	onClose,
	closeLabel = "닫기",
	footer,
	width = "md",
	scroll = "auto",
	surface = "inset",
	height = "fill",
	body = "ground",
	takesFocus = false,
	children,
}: FloatingPanelProps) {
	const titleId = useId();
	const ref = useRef<HTMLElement>(null);
	useEffect(() => {
		if (takesFocus && !ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
	}, [takesFocus]);
	const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
		// 패널에서 연 메뉴 · 고르기 · 확인 창은 패널 밖에 그려지지만 React로는 이 안에서 올라온다. 그것들의 Escape는 저마다 닫는 데 쓴다.
		if (!event.currentTarget.contains(event.target as Node)) return;
		event.preventDefault();
		// 닫기 전에 묻는 확인 창이 바로 뜨면 같은 키 입력이 `document`까지 올라가 그 창을 닫는다.
		event.stopPropagation();
		onClose?.();
	};
	const hasHeader =
		leadingAction !== undefined || title !== undefined || headerActions !== undefined || onClose !== undefined;
	const hasBody = children !== null && children !== undefined && children !== false;
	// floating(Monti 창)은 틀 바탕이고, 안쪽 보내기 칸(ChatInput, 바닥 여백 p-3)을 감싸 모서리를 그 칸 + 여백으로 계산한다.
	const ground: Surface = surface === "floating" ? "frame" : "block";
	const paper = body === "paper";
	const content =
		scroll === "none" ? (
			<div
				data-slot="floating-panel-body"
				data-scroll="none"
				data-monti-surface={paper ? "block" : undefined}
				className={`flex min-h-0 flex-1 flex-col overflow-hidden ${paper ? "bg-block" : ""}`}
			>
				{children}
			</div>
		) : (
			<ScrollArea corner={paper ? "none" : "block"}>
				<div
					data-slot="floating-panel-body"
					data-scroll="auto"
					data-monti-surface={paper ? "block" : undefined}
					className={`px-5 py-4 ${paper ? "flex-auto bg-block" : ""}`}
				>
					{children}
				</div>
			</ScrollArea>
		);
	const footerSpace =
		surface === "inset" ? "border-line-soft border-t p-3" : paper ? "border-line border-t p-3" : "px-3 pt-1 pb-3";
	const frame = surface === "floating" ? "rounded-around-5.5 bg-frame shadow-float" : "rounded-block bg-block";
	return (
		<section
			ref={ref}
			tabIndex={takesFocus ? -1 : undefined}
			onKeyDown={takesFocus ? handleKeyDown : undefined}
			data-slot="floating-panel"
			data-surface={surface}
			data-monti-surface={ground}
			data-height={height}
			aria-labelledby={title === undefined ? undefined : titleId}
			className={`flex max-w-full flex-none flex-col overflow-hidden font-sans text-ink outline-none ${height === "fill" ? "h-full" : "max-h-full"} ${frame} ${WIDTH[width]}`}
		>
			<SurfaceProvider value={ground}>
				{hasHeader ? (
					<div
						data-slot="floating-panel-header"
						className={`flex h-13 flex-none items-center gap-1 ${leadingAction ? "ps-3" : "ps-5"} pe-3 ${hasBody ? "border-line border-b" : ""}`}
					>
						{leadingAction}
						{title === undefined ? (
							<span className="flex-1" />
						) : (
							<h2 id={titleId} className="m-0 min-w-0 flex-1 truncate text-type-heading">
								{title}
							</h2>
						)}
						{headerActions}
						{onClose ? (
							<Button variant="quiet" size="sm" iconOnly aria-label={closeLabel} onClick={onClose}>
								<Icon icon={X} size="sm" />
							</Button>
						) : null}
					</div>
				) : null}
				{hasBody ? paper ? <SurfaceProvider value="block">{content}</SurfaceProvider> : content : null}
				{footer ? (
					<div data-slot="floating-panel-footer" className={`flex-none ${footerSpace}`}>
						{footer}
					</div>
				) : null}
			</SurfaceProvider>
		</section>
	);
}
