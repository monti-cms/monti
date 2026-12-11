import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";

/** 띠 자리: 틀이 만들고, 그 안의 페이지가 `PageBanner`로 띠를 보낸다. */
const BannerPlace = createContext<HTMLElement | null | undefined>(undefined);

export interface BannerAreaProps {
	/** 틀 자신의 띠(사이트 전체의 일), 넓은 일부터. */
	banner?: ReactNode;
	/** 띠 아래의 화면 전체(제목 행과 탭을 포함한 페이지). */
	children: ReactNode;
}

/**
 * 화면 맨 위의 띠 자리. 처음부터 있는 라이브 영역(`aria-live="polite"`)이라 나중에 나타난 띠와 바뀐 문장만 읽힌다. 띠가 없으면 비어
 * 자리도 차지하지 않는다. 틀의 띠가 먼저, 페이지가 보낸 띠(`PageBanner`)가 그 아래다. 페이지 전체는 띠 아래로 내려간다(겹치지 않는다).
 */
export function BannerArea({ banner, children }: BannerAreaProps) {
	const [place, setPlace] = useState<HTMLElement | null>(null);
	return (
		<BannerPlace value={place}>
			<div className="mt-banner-area" aria-live="polite">
				{banner}
				<div className="mt-banner-area-page" ref={setPlace} />
			</div>
			{children}
		</BannerPlace>
	);
}

/** 페이지의 일(저장 거절, 읽을 수 없는 키)을 화면 맨 위 띠 자리에 둔다. 띠 자리가 없는 곳(스토리, 테스트)에서는 적힌 자리에 그린다. */
export function PageBanner({ children }: { children?: ReactNode }) {
	const place = useContext(BannerPlace);
	if (children === undefined || children === null || children === false) return null;
	if (place === undefined) return <>{children}</>;
	return place ? createPortal(children, place) : null;
}
