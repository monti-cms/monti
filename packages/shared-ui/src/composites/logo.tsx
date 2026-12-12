import { MONTI_LOGO, MONTI_LOGO_RATIO } from "../assets/monti-logo.ts";

/** monti 로고. 로고가 꼭 필요한 자리(사이드바 맨 위, monti의 아바타, 떠 있는 monti 버튼)에서만 쓴다. */
export function MontiLogo({ height = 18 }: { height?: number }) {
	return (
		<img
			className="monti-logo"
			src={MONTI_LOGO}
			alt="monti"
			height={height}
			width={Math.round(height * MONTI_LOGO_RATIO)}
			draggable={false}
		/>
	);
}
