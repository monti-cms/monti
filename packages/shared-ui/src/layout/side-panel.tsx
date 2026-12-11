import { type ReactNode, useState } from "react";
import { Close } from "../icons.ts";
import { IconButton, IconButtonContext } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { ResizeHandle, useResizableWidth } from "../primitives/resize-handle.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../primitives/tabs.tsx";

export interface SidePanelProps {
	/** 머리의 제목(13px 600). 없으면 머리가 없다(그때 `label`과 `bar`). 이름표라 줄을 바꾼다. */
	title?: ReactNode;
	/** 화면 읽기 이름(제목과 다를 때, 또는 제목이 없을 때). */
	label: string;
	/** 머리 끝의 ×. 키보드로 닫으면 포커스가 패널을 연 컨트롤로 돌아간다. Esc는 패널을 닫지 않는다. */
	onClose?: () => void;
	closeLabel?: string;
	/** × 앞의 아이콘 버튼들(28px). */
	actions?: ReactNode;
	/** 머리 자리의 고정된 줄(탭 행). */
	bar?: ReactNode;
	/** 본문(양옆 24px). 길면 본문만 스크롤된다. */
	children: ReactNode;
	/** 발(위에 선): 보통 알약 하나. */
	footer?: ReactNode;
	/** 시작 폭: `side` 360px(목록 옆의 파일, 활동), `panel` 360px(속성), `assistant` 380px. 왼쪽 가장자리를 끌어 그 두 배까지 넓히고, 시작 폭보다 좁히지 않는다. */
	width?: "side" | "panel" | "assistant";
	/** 바꾼 폭을 기억할 이름. 없으면 `panel:<width>`(같은 종류의 패널끼리 나눈다). */
	resizeKey?: string;
	/** 너비 손잡이의 이름. */
	resizeLabel?: string;
}

const START_WIDTH = { side: 360, panel: 360, assistant: 380 } as const;

/**
 * 함께 보는 패널: 창 오른쪽에, 페이지를 가리지 않고 그 옆에 선다. 도구 바탕, 왼쪽 안쪽 선, 48px 머리(왼쪽 24px). 머리 줄도 오른쪽 24px 안에서
 * 끝나, ×의 상자(와 가리킨 바탕)가 본문의 끝 선에서 끝난다.
 */
export function SidePanel({
	title,
	label,
	onClose,
	closeLabel,
	actions,
	bar,
	children,
	footer,
	width = "side",
	resizeKey,
	resizeLabel,
}: SidePanelProps) {
	const labels = useUiLabels();
	const start = START_WIDTH[width];
	const size = useResizableWidth({ key: resizeKey ?? `panel:${width}`, initial: start, min: start, max: start * 2 });
	const [opener] = useState(() =>
		typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null),
	);
	const close = (byKeys: boolean) => {
		onClose?.();
		if (byKeys && opener?.isConnected) requestAnimationFrame(() => opener.focus());
	};
	return (
		<aside className="mt-side-panel" aria-label={label} data-width={width} style={{ width: size.width }}>
			<ResizeHandle
				edge="start"
				value={size.width}
				min={size.min}
				max={size.max}
				onChange={size.change}
				onReset={size.reset}
				resizing={size.resizing}
				label={resizeLabel}
			/>
			{(title !== undefined || onClose !== undefined || actions !== undefined) && (
				<div className="mt-side-panel-head">
					{title !== undefined && <h2 className="mt-side-panel-title">{title}</h2>}
					<span className="mt-side-panel-actions">
						<IconButtonContext value={{ size: "sm" }}>
							{actions}
							{onClose && (
								<IconButton label={closeLabel ?? labels.close} onClick={(event) => close(event.detail === 0)}>
									<Close />
								</IconButton>
							)}
						</IconButtonContext>
					</span>
				</div>
			)}
			{bar !== undefined && <div className="mt-side-panel-bar">{bar}</div>}
			<div className="mt-side-panel-body">{children}</div>
			{footer !== undefined && <div className="mt-side-panel-footer">{footer}</div>}
		</aside>
	);
}

export interface PropertyPanelProps {
	label: string;
	/** 탭(속성 · 검색 노출 …). 고친 것이 있는 탭은 점을 단다. */
	tabs: readonly { value: string; label: string; dot?: "warning"; dotLabel?: string }[];
	value: string;
	onValueChange: (value: string) => void;
	/** 고른 탭의 속성 묶음(`PropertyGroup`들). 탭 바 아래 20px, 묶음 사이 24px. */
	children: ReactNode;
}

/** 글의 속성 창: 머리와 × 대신 탭 바가 맨 윗줄인 360px 사이드 패널. */
export function PropertyPanel({ label, tabs, value, onValueChange, children }: PropertyPanelProps) {
	return (
		<Tabs value={value} onValueChange={(next) => onValueChange(String(next))}>
			<SidePanel
				label={label}
				width="panel"
				bar={
					<TabsList variant="bar" inset="panel" aria-label={label}>
						{tabs.map((tab) => (
							<TabsTrigger key={tab.value} value={tab.value} dot={tab.dot} dotLabel={tab.dotLabel}>
								{tab.label}
							</TabsTrigger>
						))}
					</TabsList>
				}
			>
				<TabsContent value={value}>
					<div className="mt-property-panel">{children}</div>
				</TabsContent>
			</SidePanel>
		</Tabs>
	);
}
