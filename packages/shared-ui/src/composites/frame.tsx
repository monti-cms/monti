import { PanelLeftOpen } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../primitives/button.tsx";
import { Icon } from "../primitives/icon.tsx";
import { useUiLabels } from "../primitives/labels.tsx";

export interface AppFrameProps {
	/** 사이드바(없으면 페이지가 화면 전체를 쓴다: 편집기). */
	sidebar?: ReactNode;
	/** 사이드바를 접었는지. 접으면 왼쪽 위에 펼치기 버튼만 남는다. */
	collapsed?: boolean;
	onExpand?: () => void;
	children: ReactNode;
}

/** 관리자 틀: 왼쪽에 12px 떨어져 뜬 사이드바, 그 옆의 페이지. */
export function AppFrame({ sidebar, collapsed, onExpand, children }: AppFrameProps) {
	const labels = useUiLabels();
	return (
		<div className="monti-frame" data-sidebar={sidebar && !collapsed ? "open" : sidebar ? "collapsed" : undefined}>
			{sidebar && !collapsed ? <div className="monti-frame-sidebar">{sidebar}</div> : null}
			{sidebar && collapsed ? (
				<div className="monti-frame-expand">
					<Button iconOnly size="sm" variant="quiet" aria-label={labels.expand} onClick={onExpand}>
						<Icon icon={PanelLeftOpen} />
					</Button>
				</div>
			) : null}
			<main className="monti-frame-main">{children}</main>
		</div>
	);
}

/** 사이드바 옆 페이지의 칸: 위 32, 좌우 40 여백. */
export function PageColumn({ children }: { children: ReactNode }) {
	return <div className="monti-page-column">{children}</div>;
}
