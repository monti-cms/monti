import type { ReactNode } from "react";
import { ArrowRight } from "../icons.ts";
import { Count } from "../primitives/count.tsx";

export interface EmptyProps {
	/** "아직 글이 없습니다." */
	title: ReactNode;
	/** 단계로 무엇이 빠졌는지 말할 수 없을 때만 두는 조용한 한 줄. */
	description?: ReactNode;
	/** 할 수 있는 일을 차례로(`EmptyStep`). */
	children?: ReactNode;
}

/** 목록이 "아직 아무것도 없다"를 말할 때. 상자 없이, 설명 대신 할 수 있는 일을 늘어놓는다. 찾거나 걸러서 없는 것은 `NoMatchRow`다. */
export function Empty({ title, description, children }: EmptyProps) {
	return (
		<div className="mt-empty">
			<p className="mt-empty-title">{title}</p>
			{description !== undefined && <p className="mt-empty-description">{description}</p>}
			{children !== undefined && <div className="mt-empty-steps">{children}</div>}
		</div>
	);
}

export interface EmptyStepProps {
	/** 고를 일의 이름(16 / 600). 이름표라 줄을 바꾼다. */
	children: ReactNode;
	/** "01": 순서가 정말 중요할 때만. */
	number?: string;
	href?: string;
	onSelect?: () => void;
}

/** 빈 상태의 한 일: 선택지 크기의 이름, 끝의 화살표, 아래 구분선. 키보드가 오면 줄 안쪽에 고리를 그린다(바탕은 깔지 않는다). */
export function EmptyStep({ children, number, href, onSelect }: EmptyStepProps) {
	const inner = (
		<>
			{number !== undefined && (
				<span className="mt-empty-step-number">
					<Count>{number}</Count>
				</span>
			)}
			<span className="mt-empty-step-name">{children}</span>
			<span className="mt-empty-step-arrow" aria-hidden="true">
				<ArrowRight />
			</span>
		</>
	);
	return href !== undefined ? (
		<a className="mt-empty-step" href={href}>
			{inner}
		</a>
	) : (
		<button type="button" className="mt-empty-step" onClick={onSelect}>
			{inner}
		</button>
	);
}
