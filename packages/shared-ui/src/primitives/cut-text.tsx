import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

export interface CutTextProps {
	/** 값(제목, 주소, 칸의 글자). 이름표(라벨)에는 쓰지 않는다: 라벨은 줄을 바꾼다. */
	children: ReactNode;
	/** 툴팁이 말할 온전한 값. 없으면 보이는 글자 그대로다. */
	whole?: string;
	/** `mono`: 적힌 그대로의 값(주소, 식별자). */
	mono?: boolean;
	/** 글자 색. 없으면 담은 것의 색을 따른다. */
	tone?: "muted" | "subtle" | "faint";
	/** 줄 안에서 먼저 줄어드는 쪽(제목 뒤의 주소). */
	yields?: boolean;
	/** 잘려 있는 동안만 Tab이 멈춰 키보드로도 읽는다(알림 띠의 문장). 잘리지 않으면 멈추지 않는다. */
	stop?: boolean;
}

/** 넘치는지는 그때그때 잰다: 줄인 글자가 상자보다 넓을 때만 툴팁이 뜬다. */
const isCut = (box: HTMLElement | null) => box !== null && box.scrollWidth > box.clientWidth + 0.5;

/**
 * 값 하나를 한 줄에 두고, 자리가 모자라면 끝을 "…"로 자른다. 잘렸을 때만 가리키면 툴팁(300px에서 줄을 바꿈)이 온전한 값을 말한다.
 * 잘리지 않았으면 툴팁이 없다. Tab이 멈추는 자리가 아니다(키보드는 값을 담은 링크나 행이 받는다).
 */
export function CutText({ children, whole, mono, tone, yields, stop }: CutTextProps) {
	const box = useRef<HTMLSpanElement | null>(null);
	const [open, setOpen] = useState(false);
	const [said, setSaid] = useState("");
	const [cut, setCut] = useState(false);
	useLayoutEffect(() => {
		const element = box.current;
		if (!stop || !element || typeof ResizeObserver === "undefined") return;
		const measure = () => setCut(isCut(element));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [stop]);
	return (
		<BaseTooltip.Root
			open={open}
			disableHoverablePopup
			onOpenChange={(next) => {
				if (!next) return setOpen(false);
				if (!isCut(box.current)) return;
				setSaid(whole ?? box.current?.textContent ?? "");
				setOpen(true);
			}}
		>
			<BaseTooltip.Trigger
				render={
					<span
						ref={box}
						className="mt-cut"
						data-mono={mono || undefined}
						data-tone={tone}
						data-yields={yields || undefined}
						tabIndex={stop && cut ? 0 : undefined}
					/>
				}
			>
				{children}
			</BaseTooltip.Trigger>
			<BaseTooltip.Portal>
				<BaseTooltip.Positioner side="top" sideOffset={6} collisionPadding={8} className="mt-tooltip-positioner">
					<BaseTooltip.Popup className="mt-cut-tip mt-surface mt-text-caption mt-tooltip">{said}</BaseTooltip.Popup>
				</BaseTooltip.Positioner>
			</BaseTooltip.Portal>
		</BaseTooltip.Root>
	);
}
