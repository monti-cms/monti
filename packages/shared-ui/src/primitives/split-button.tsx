import { Button as BaseButton } from "@base-ui/react/button";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { BUSY_GUARD } from "./busy.ts";
import { ButtonLabel } from "./button-label.tsx";
import { Caret } from "./caret.tsx";
import { EDGE_GAP, MenuCard } from "./menu.tsx";
import { Spinner } from "./spinner.tsx";
import { Tooltip } from "./tooltip.tsx";

export interface SplitButtonProps {
	/** 주된 동작의 말. */
	children: ReactNode;
	onClick?: () => void;
	/** ▾ 반의 화면 읽기 이름이자 툴팁. */
	menuLabel: string;
	/** ▾가 여는 메뉴의 행들(같은 동작의 다른 방법만). */
	menu: ReactNode;
	/** `primary`(기본, 검은 알약) 또는 `secondary`(회색 알약: 주 동작이 아닌 상태). */
	variant?: "primary" | "secondary";
	/** 말 앞의 16px 아이콘. 일하는 동안 고리가 그 자리에 선다. */
	icon?: ReactNode;
	/** 일하는 중: 양쪽 반 모두 누를 수 없고, 포커스는 누른 반에 남는다. 쉴 때 `false`를 주면 폭을 지킨다. */
	loading?: boolean;
	/** 지금 정말 할 수 없을 때만(말이 까닭을 말한다: "발행됨"). 왼쪽 반은 포커스를 지킨다. */
	disabled?: boolean;
	/** 바꿔 달 다른 말들: 가장 넓은 말의 폭을 차지한다. */
	reserve?: readonly string[];
	id?: string;
}

/**
 * 나뉜 알약: 주된 동작과 그 변형(▾)을 담는 32px 알약 하나. 주 반은 왼쪽 14 · 오른쪽 12, ▾ 반은 8 · 10이고 사이에 14px 선.
 * 메뉴는 알약 전체 아래, 끝에 맞춰 열린다. 누를 수 없는 알약은 메뉴를 열지 않는다.
 */
export function SplitButton({
	children,
	onClick,
	menuLabel,
	menu,
	variant = "primary",
	icon,
	loading,
	disabled = false,
	reserve,
	id,
}: SplitButtonProps) {
	const busy = loading === true;
	const inert = disabled || busy;
	const [open, setOpen] = useState(false);
	if (inert && open) setOpen(false);
	const pill = useRef<HTMLDivElement>(null);
	const main = useRef<HTMLButtonElement>(null);
	const caret = useRef<HTMLButtonElement>(null);
	// ▾ 반이 포커스를 가진 채 알약이 꺼지면(메뉴에서 골라 발행), 포커스를 한 번만 왼쪽 반으로 넘긴다.
	useLayoutEffect(() => {
		if (disabled && document.activeElement === caret.current) main.current?.focus();
	}, [disabled]);
	return (
		// biome-ignore lint/a11y/useSemanticElements: 두 버튼을 한 알약으로 묶는 이름 없는 묶음이다(fieldset은 폼의 칸 묶음).
		<div
			ref={pill}
			role="group"
			className="mt-split mt-text-label"
			data-variant={variant}
			data-disabled={disabled || undefined}
		>
			<BaseButton
				ref={main}
				id={id}
				className="mt-split-main"
				disabled={inert}
				focusableWhenDisabled
				aria-busy={busy || undefined}
				onClick={onClick}
				{...(inert ? BUSY_GUARD : {})}
			>
				{icon !== undefined && <span className="mt-icon">{busy ? <Spinner /> : icon}</span>}
				<ButtonLabel
					reserve={reserve}
					loading={busy}
					spinner={icon === undefined && loading !== undefined ? "md" : undefined}
				>
					{children}
				</ButtonLabel>
			</BaseButton>
			<BaseMenu.Root open={open && !inert} onOpenChange={(next) => setOpen(next && !inert)}>
				<Tooltip label={menuLabel} side="bottom">
					<BaseMenu.Trigger
						render={
							<BaseButton
								ref={caret}
								className="mt-split-caret"
								aria-label={menuLabel}
								disabled={inert}
								focusableWhenDisabled={busy && !disabled}
								{...(busy && !disabled ? BUSY_GUARD : {})}
							/>
						}
					>
						<span className="mt-split-divider" aria-hidden="true" />
						<Caret ink />
					</BaseMenu.Trigger>
				</Tooltip>
				<BaseMenu.Portal>
					<BaseMenu.Positioner
						className="mt-menu-positioner"
						anchor={pill}
						align="end"
						sideOffset={4}
						collisionPadding={EDGE_GAP}
					>
						<MenuCard width="menu">{menu}</MenuCard>
					</BaseMenu.Positioner>
				</BaseMenu.Portal>
			</BaseMenu.Root>
		</div>
	);
}
