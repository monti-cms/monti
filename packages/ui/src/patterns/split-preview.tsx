import { Eye, X } from "lucide-react";
import {
	createContext,
	type ReactNode,
	type RefObject,
	useCallback,
	useContext,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { Button, Icon, Tooltip } from "../foundation.ts";
import { closeOnEscape } from "../lib/escape-close.ts";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn } from "../lib/utils.ts";
import { ToggleButton } from "./controls.tsx";

// 고치는 내용 바로 옆에 그 결과를 세워 두는 틀(설정 > 컬렉션 > 필드의 폼 미리보기).

/** 내용과 미리보기가 넉넉히 나란히 서는 가장 좁은 폭(px). 아래 `@max-[560px]`와 같은 값이다. */
const ROOMY = 560;
/** 머리 줄의 `미리보기` 버튼을 아이콘만으로 줄이는 폭(px). 오른쪽 패널이 열려 본문이 좁아져도 제목 자리를 지킨다. */
const COMPACT = 420;

interface SplitPreviewContextValue {
	open: boolean;
	sidePanelOpen: boolean;
	shown: boolean;
	compact: boolean;
	toggleRef: RefObject<HTMLButtonElement | null>;
	setBody: (el: HTMLDivElement | null) => void;
	onToggle: () => void;
	onClose: () => void;
}

const SplitPreviewContext = createContext<SplitPreviewContextValue | null>(null);

function useSplitPreview(name: string): SplitPreviewContextValue {
	const value = useContext(SplitPreviewContext);
	if (!value) throw new Error(`${name}는 SplitPreview 안에서 써야 합니다.`);
	return value;
}

export interface SplitPreviewProps {
	open: boolean;
	/**
	 * 여닫는 버튼 · 닫기 · 미리보기 안의 Escape가 부른다. `roomy`는 본문 폭이 560px 이상인지다. 좁은데 오른쪽 패널이 열려 있으면
	 * 켜도 보이지 않으므로, 부르는 쪽이 패널을 함께 닫는다.
	 */
	onOpenChange: (open: boolean, place: { roomy: boolean }) => void;
	/** 화면 오른쪽 패널이 열려 있는지. 그동안 폭이 560px보다 좁으면 미리보기를 숨기고, 패널이 닫히면 적던 값 그대로 다시 보인다. */
	sidePanelOpen?: boolean;
	children: ReactNode;
}

/**
 * 미리보기 토글 버튼(`SplitPreviewToggle`)과 나란히 서는 본문·판(`SplitPreviewBody`)을 잇는 문맥 틀.
 * 토글은 구역 머리(`PageSection.actions`)에 두고, 본문은 내용 오른쪽에 284px 미리보기 판을 세워 별도 도구 줄을 만들지 않는다.
 */
export function SplitPreview({ open, onOpenChange, sidePanelOpen = false, children }: SplitPreviewProps) {
	const bodyRef = useRef<HTMLDivElement | null>(null);
	const toggleRef = useRef<HTMLButtonElement | null>(null);
	const [body, setBodyNode] = useState<HTMLDivElement | null>(null);
	const [size, setSize] = useState({ roomy: true, compact: false });

	const setBody = useCallback((el: HTMLDivElement | null) => {
		bodyRef.current = el;
		setBodyNode(el);
	}, []);

	useLayoutEffect(() => {
		if (!body) return;
		const measure = () => {
			const width = body.getBoundingClientRect().width;
			const roomy = width >= ROOMY;
			const compact = width > 0 && width < COMPACT;
			setSize((prev) => (prev.roomy === roomy && prev.compact === compact ? prev : { roomy, compact }));
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(body);
		return () => observer.disconnect();
	}, [body]);

	// 본문이 내려가면 다음 번 마운트 때 기본 넓음 상태로 시작한다.
	useEffect(() => {
		if (!body) setSize({ roomy: true, compact: false });
	}, [body]);

	const isRoomy = () => (bodyRef.current?.getBoundingClientRect().width ?? 0) >= ROOMY;
	const shown = open && (!sidePanelOpen || size.roomy);
	const onToggle = () => {
		const fits = isRoomy();
		// 미리보기가 켜져 있지만 오른쪽 패널 때문에 숨어 있으면, 첫 클릭으로 패널을 닫고 바로 보여 준다.
		const hiddenBySidePanel = open && sidePanelOpen && !fits;
		onOpenChange(hiddenBySidePanel ? true : !open, { roomy: fits });
	};
	const onClose = () => {
		onOpenChange(false, { roomy: isRoomy() });
		toggleRef.current?.focus();
	};

	return (
		<SplitPreviewContext.Provider
			value={{ open, sidePanelOpen, shown, compact: size.compact, toggleRef, setBody, onToggle, onClose }}
		>
			{children}
		</SplitPreviewContext.Provider>
	);
}

export interface SplitPreviewToggleProps {
	/** 미리보기를 여닫는 버튼의 이름(`미리보기`). */
	label: string;
}

/** 구역 머리(`PageSection.actions`)에 놓는 `미리보기` 토글 버튼. 폭이 좁아지면 아이콘과 말풍선으로 줄고, 닫기나 Escape 뒤 초점이 돌아온다. */
export function SplitPreviewToggle({ label }: SplitPreviewToggleProps) {
	const { shown, compact, toggleRef, onToggle } = useSplitPreview("SplitPreviewToggle");
	return (
		<Tooltip label={label} disabled={!compact}>
			<ToggleButton
				ref={toggleRef}
				pressed={shown}
				iconOnly={compact}
				aria-label={compact ? label : undefined}
				onClick={onToggle}
			>
				<Icon icon={Eye} size="sm" />
				{compact ? null : label}
			</ToggleButton>
		</Tooltip>
	);
}

export interface SplitPreviewBodyProps {
	/** 미리보기 판의 이름(`폼 미리보기`). */
	title: string;
	closeLabel?: string;
	/** 미리보기의 내용. */
	preview: ReactNode;
	/** 고치는 내용(필드 목록). */
	children: ReactNode;
}

/** 내용 오른쪽에 284px 미리보기 판을 나란히 세운다. 아래로는 내려가지 않는다. */
export function SplitPreviewBody(inputProps: SplitPreviewBodyProps) {
	const uiText = useUiMessages();
	const { title, closeLabel = uiText.close, preview, children } = inputProps;

	const titleId = useId();
	const { open, sidePanelOpen, setBody, onClose } = useSplitPreview("SplitPreviewBody");
	return (
		<div ref={setBody} data-slot="split-preview" className="@container flex items-start gap-4">
			<div data-slot="split-preview-content" className="min-w-0 flex-1">
				{children}
			</div>
			{open ? (
				<section
					data-slot="split-preview-panel"
					aria-labelledby={titleId}
					onKeyDown={closeOnEscape(onClose)}
					className={cn(
						"flex w-71 flex-none flex-col rounded-around-4 border border-line bg-block font-sans text-ink",
						sidePanelOpen ? "@max-[560px]:hidden" : "@max-[560px]:max-w-1/2",
					)}
				>
					<div className="flex h-11 flex-none items-center gap-1 border-line-soft border-b ps-4 pe-2.5">
						<h3 id={titleId} className="m-0 min-w-0 flex-1 truncate font-semibold text-type-control">
							{title}
						</h3>
						<Button variant="quiet" size="xs" iconOnly aria-label={closeLabel} onClick={onClose}>
							<Icon icon={X} size="sm" />
						</Button>
					</div>
					<div className="p-4">{preview}</div>
				</section>
			) : null}
		</div>
	);
}
