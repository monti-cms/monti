import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { Fragment, useLayoutEffect, useRef, useState } from "react";

export interface LocaleCode {
	/** 언어 코드("ko"). 대문자로 적는다. */
	code: string;
	/** 발행 뒤 바뀐 언어: 코드 뒤에 경고 표시색의 6px 점. */
	changed?: boolean;
}

export interface LocaleCodesProps {
	/** 행의 언어들. 제 언어(원문)가 먼저다. */
	codes: readonly LocaleCode[];
	/** 모든 언어를 이름으로 이은 말("한국어, 영어(바뀜)"): 툴팁과 화면 읽기가 말한다. */
	names: string;
}

/** 점 하나가 차지하는 너비(6px 점과 앞 2px)를 글자 너비로 센다. */
const DOT_ROOM = 8;

const written = (codes: readonly LocaleCode[], shown: number) =>
	`${codes
		.slice(0, shown)
		.map((each) => each.code.toUpperCase())
		.join(" · ")}${codes.length > shown ? ` +${codes.length - shown}` : ""}`;

const dotsIn = (codes: readonly LocaleCode[], shown: number) =>
	codes.slice(0, shown).filter((each) => each.changed).length;

/**
 * 목록의 언어 칸: 칸에 들어가는 만큼 코드를 적고("KO · EN") 나머지는 센다("KO +1"). 칸을 넓히면 더 적힌다. 가장 짧은 꼴도 들어가지
 * 않으면 "…"로 자른다. 세기만 한 언어가 있거나 잘렸을 때 가리키면 툴팁이 모든 언어를 이름으로 말하고, 화면 읽기는 늘 이름을 읽는다.
 * 코드는 mono라 자리를 글자 수로 센다.
 */
export function LocaleCodes({ codes, names }: LocaleCodesProps) {
	const box = useRef<HTMLSpanElement>(null);
	const unit = useRef<HTMLSpanElement>(null);
	// 재기 전에는 가장 짧은 꼴: 넘치지 않는다.
	const [shown, setShown] = useState(1);
	const [cut, setCut] = useState(false);
	const [open, setOpen] = useState(false);
	const key = codes.map((each) => `${each.code}${each.changed ? "*" : ""}`).join(" ");
	useLayoutEffect(() => {
		const node = box.current;
		if (!node || typeof ResizeObserver === "undefined") return;
		const each = key.split(" ").map((part) => ({ code: part.replace("*", ""), changed: part.endsWith("*") }));
		const measure = () => {
			const character = unit.current?.getBoundingClientRect().width ?? 0;
			if (character === 0) return;
			const room = node.clientWidth;
			const width = (count: number) => written(each, count).length * character + dotsIn(each, count) * DOT_ROOM;
			let fits = each.length;
			while (fits > 1 && width(fits) > room) fits -= 1;
			setShown(fits);
			setCut(width(fits) > room + 0.5);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	}, [key]);
	const partial = shown < codes.length || cut;
	const visible = codes.slice(0, shown);
	return (
		<BaseTooltip.Root open={open && partial} disableHoverablePopup onOpenChange={(next) => setOpen(next && partial)}>
			<BaseTooltip.Trigger render={<span ref={box} className="mt-locale-codes" />}>
				<span ref={unit} className="mt-locale-codes-unit" aria-hidden="true">
					0
				</span>
				<span className="mt-locale-codes-text" aria-hidden="true">
					{visible.map((each, index) => (
						<Fragment key={each.code}>
							{index > 0 && " · "}
							{each.code.toUpperCase()}
							{each.changed && <span className="mt-locale-codes-dot" />}
						</Fragment>
					))}
					{codes.length > shown && ` +${codes.length - shown}`}
				</span>
				<span className="mt-sr-only">{names}</span>
			</BaseTooltip.Trigger>
			<BaseTooltip.Portal>
				<BaseTooltip.Positioner side="top" sideOffset={6} collisionPadding={8} className="mt-tooltip-positioner">
					<BaseTooltip.Popup className="mt-cut-tip mt-surface mt-text-caption mt-tooltip">{names}</BaseTooltip.Popup>
				</BaseTooltip.Positioner>
			</BaseTooltip.Portal>
		</BaseTooltip.Root>
	);
}
