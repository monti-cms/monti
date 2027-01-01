import { Eye, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button, Icon } from "../foundation.ts";
import { closeOnEscape } from "../lib/escape-close.ts";
import { cn } from "../lib/utils.ts";
import { ToggleButton } from "./controls.tsx";

// 고치는 내용 바로 옆에 그 결과를 세워 두는 틀(설정 > 컬렉션 > 필드의 폼 미리보기).

/** 내용과 미리보기가 넉넉히 나란히 서는 가장 좁은 폭(px). 아래 `@max-[560px]`와 같은 값이다. */
const ROOMY = 560;

export interface SplitPreviewProps {
	/** 오른쪽 위에서 미리보기를 여닫는 버튼의 이름(`미리보기`). */
	label: string;
	/** 미리보기 판의 이름(`폼 미리보기`). */
	title: string;
	closeLabel?: string;
	open: boolean;
	/**
	 * 여닫는 버튼 · 닫기 · 미리보기 안의 Escape가 부른다. `roomy`는 지금 폭이 560px 이상인지다. 좁은데 오른쪽 패널이 열려 있으면
	 * 켜도 보이지 않으므로, 부르는 쪽이 패널을 함께 닫는다.
	 */
	onOpenChange: (open: boolean, place: { roomy: boolean }) => void;
	/** 화면 오른쪽 패널이 열려 있는지. 그동안 폭이 560px보다 좁으면 미리보기를 숨기고, 패널이 닫히면 적던 값 그대로 다시 보인다. */
	sidePanelOpen?: boolean;
	/** 미리보기의 내용. */
	preview: ReactNode;
	/** 고치는 내용(필드 목록). */
	children: ReactNode;
}

/** 위에 여닫는 버튼을 두고, 열면 내용 오른쪽에 284px 미리보기 판이 나란히 선다. 아래로는 내려가지 않는다. 닫으면 초점이 여닫는 버튼으로 돌아온다. */
export function SplitPreview({
	label,
	title,
	closeLabel = "닫기",
	open,
	onOpenChange,
	sidePanelOpen = false,
	preview,
	children,
}: SplitPreviewProps) {
	const titleId = useId();
	const root = useRef<HTMLDivElement>(null);
	const toggle = useRef<HTMLButtonElement>(null);
	const [roomy, setRoomy] = useState(true);
	useEffect(() => {
		const el = root.current;
		if (!el) return;
		const measure = () => setRoomy(el.getBoundingClientRect().width >= ROOMY);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	const isRoomy = () => (root.current?.getBoundingClientRect().width ?? 0) >= ROOMY;
	const shown = open && (!sidePanelOpen || roomy);
	const change = (next: boolean) => onOpenChange(next, { roomy: isRoomy() });
	const toggleClick = () => {
		const fits = isRoomy();
		// 미리보기가 켜져 있지만 오른쪽 패널 때문에 숨어 있으면, 첫 클릭으로 패널을 닫고 바로 보여 준다.
		const hiddenBySidePanel = open && sidePanelOpen && !fits;
		onOpenChange(hiddenBySidePanel ? true : !open, { roomy: fits });
	};
	const close = () => {
		change(false);
		toggle.current?.focus();
	};
	return (
		<div ref={root} data-slot="split-preview" className="@container flex flex-col gap-2">
			<div className="flex justify-end">
				<ToggleButton ref={toggle} pressed={shown} onClick={toggleClick}>
					<Icon icon={Eye} size="sm" />
					{label}
				</ToggleButton>
			</div>
			<div className="flex items-start gap-4">
				<div data-slot="split-preview-content" className="min-w-0 flex-1">
					{children}
				</div>
				{open ? (
					<section
						data-slot="split-preview-panel"
						aria-labelledby={titleId}
						onKeyDown={closeOnEscape(close)}
						className={cn(
							"flex w-71 flex-none flex-col rounded-around-4 border border-line bg-block font-sans text-ink",
							sidePanelOpen ? "@max-[560px]:hidden" : "@max-[560px]:max-w-1/2",
						)}
					>
						<div className="flex h-11 flex-none items-center gap-1 border-line-soft border-b ps-4 pe-2.5">
							<h3 id={titleId} className="m-0 min-w-0 flex-1 truncate font-semibold text-type-control">
								{title}
							</h3>
							<Button variant="quiet" size="xs" iconOnly aria-label={closeLabel} onClick={close}>
								<Icon icon={X} size="sm" />
							</Button>
						</div>
						<div className="p-4">{preview}</div>
					</section>
				) : null}
			</div>
		</div>
	);
}
