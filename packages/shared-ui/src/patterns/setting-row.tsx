import type { ReactNode } from "react";

export interface SettingRowProps {
	/** 설정의 이름(14px 500). 줄을 바꾸고 자르지 않는다. */
	title: ReactNode;
	/** 이름 아래 2px의 풀이(13px `fg-subtle`). */
	description?: ReactNode;
	/** 앞의 표시(사람 표시 32px 원 같은 것). */
	lead?: ReactNode;
	/** 끝의 컨트롤(스위치, 버튼). */
	control?: ReactNode;
	/** 컨트롤을 이름 줄에(`start`, 스위치) 또는 줄 가운데에(`center`, 버튼) 세운다. */
	align?: "start" | "center";
	/** 지우는 일의 줄: 위험색 테두리 상자(10px 모서리, 안쪽 16px), 이름 600, 안의 버튼 6px 모서리. */
	tone?: "danger";
}

/** 설정 한 줄: 앞의 표시, 이름과 풀이, 끝의 컨트롤. */
export function SettingRow({ title, description, lead, control, align = "start", tone }: SettingRowProps) {
	return (
		<div
			className="mt-setting-row"
			data-align={align}
			data-tone={tone}
			data-shape={tone === "danger" ? "square" : undefined}
		>
			{lead !== undefined && <span className="mt-setting-row-lead">{lead}</span>}
			<div className="mt-setting-row-text">
				<div className="mt-setting-row-title">{title}</div>
				{description !== undefined && <div className="mt-setting-row-description">{description}</div>}
			</div>
			{control !== undefined && <div className="mt-setting-row-control">{control}</div>}
		</div>
	);
}
