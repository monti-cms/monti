import type { ReactNode } from "react";
import { OverflowMenuHorizontal } from "../icons.ts";
import { CutText } from "../primitives/cut-text.tsx";
import { IconButton } from "../primitives/icon-button.tsx";
import { useUiLabels } from "../primitives/labels.tsx";
import { DropdownMenu, MenuItem } from "../primitives/menu.tsx";

export interface PageHeaderProps {
	/** 페이지 제목(`text-page`). 이름표라 줄을 바꿀 뿐 자르지 않는다. `PagePath`를 줄 수도 있다. */
	title: ReactNode;
	/** 제목 옆의 mono 주소 규칙(`/posts/:slug`, 적힌 그대로의 값). */
	address?: string;
	/** 제목 옆의 sans 말(개수, 남은 날, 시각). 주소와 함께 오면 주소 뒤다. */
	note?: ReactNode;
	/** 제목 위의 돌아가는 길(폴더 경로, 12px). `ruled`만. */
	trail?: ReactNode;
	/** 오른쪽 동작: 보조 알약이 먼저, 하나뿐인 주 알약이 마지막. */
	children?: ReactNode;
	/** 맨 끝의 어시스턴트 버튼 자리(앱이 한 번 준다). 상자가 끝 선에서 끝난다. */
	assistant?: ReactNode;
	/**
	 * `ruled`(기본): 36px 제목 행과 그 아래 잉크 선(`border-contrast`, 페이지에서 이 선이 있는 곳은 여기뿐이다).
	 * `bar`: 2026-11 개편의 한 줄 머리(위 12px, 줄 가운데 정렬, 선 없음).
	 */
	layout?: "ruled" | "bar";
}

/** 콘텐츠 페이지의 머리. 제목이 길면 줄을 바꾸고, 동작은 오른쪽 끝에 제 크기로 남는다. */
export function PageHeader({ title, address, note, trail, children, assistant, layout = "ruled" }: PageHeaderProps) {
	return (
		<header className="mt-page-header" data-layout={layout}>
			{trail !== undefined && layout === "ruled" && <div className="mt-page-header-trail">{trail}</div>}
			<div className="mt-page-header-row">
				<div className="mt-page-header-title">
					<h1 className="mt-page-header-name">{title}</h1>
					{address !== undefined && (
						<span className="mt-page-header-address">
							<CutText mono>{address}</CutText>
						</span>
					)}
					{note !== undefined && <span className="mt-page-header-note">{note}</span>}
				</div>
				{(children !== undefined || assistant !== undefined) && (
					<div className="mt-page-header-actions">
						{children}
						{assistant !== undefined && <span className="mt-page-header-assistant">{assistant}</span>}
					</div>
				)}
			</div>
		</header>
	);
}

export interface PathStep {
	label: string;
	/** 누르면 그 폴더로 돌아간다. */
	onSelect?: () => void;
	href?: string;
}

export interface PagePathProps {
	/** 위 폴더들(맨 위부터). 각각 그리로 돌아가는 버튼이다. */
	steps: readonly PathStep[];
	/** 연 폴더의 이름(잉크). 값이라 길면 끝에서 "…"로 잘리고 가리키면 다 보인다. */
	current: string;
	/** 깊은 폴더: 첫 폴더와 연 폴더 사이의 이 수만큼을 32px ⋯ 하나로 접고, 누르면 메뉴로 연다. */
	fold?: number;
	/** ⋯의 이름. 없으면 `UiLabels.more`. */
	foldLabel?: string;
	/** 경로 전체의 이름(화면 읽기). */
	label: string;
}

function Step({ step }: { step: PathStep }) {
	const words = <CutText>{step.label}</CutText>;
	return step.href !== undefined ? (
		<a className="mt-page-path-step" href={step.href}>
			{words}
		</a>
	) : (
		<button type="button" className="mt-page-path-step" onClick={step.onSelect}>
			{words}
		</button>
	);
}

/** 페이지 제목 자리에 쓰는 폴더까지의 길: 위 폴더는 흐린 잉크 버튼, 사이에 "/"(좌우 10px), 연 폴더는 잉크. 제목 행 안에 머문다. */
export function PagePath({ steps, current, fold = 0, foldLabel, label }: PagePathProps) {
	const labels = useUiLabels();
	const folded = fold > 0 && steps.length > 1 ? steps.slice(1, 1 + fold) : [];
	const shown = folded.length > 0 ? [steps[0], ...steps.slice(1 + folded.length)] : steps;
	return (
		<nav className="mt-page-path" aria-label={label}>
			<ol className="mt-page-path-list">
				{shown.map((step, index) =>
					step ? (
						<li key={`${index}-${step.label}`} className="mt-page-path-item">
							<Step step={step} />
							<span className="mt-page-path-sep" aria-hidden="true">
								/
							</span>
							{index === 0 && folded.length > 0 && (
								<>
									<DropdownMenu
										trigger={
											<IconButton label={foldLabel ?? labels.more}>
												<OverflowMenuHorizontal />
											</IconButton>
										}
									>
										{folded.map((each) => (
											<MenuItem key={each.label} onSelect={each.onSelect}>
												{each.label}
											</MenuItem>
										))}
									</DropdownMenu>
									<span className="mt-page-path-sep" aria-hidden="true">
										/
									</span>
								</>
							)}
						</li>
					) : null,
				)}
				<li className="mt-page-path-current mt-page-path-item" aria-current="page">
					<CutText>{current}</CutText>
				</li>
			</ol>
		</nav>
	);
}
