import { type ReactNode, useId } from "react";

export interface PropertyGroupProps {
	/** 묶음 이름(11px 흐림). 없으면 이름 없는 묶음이다. */
	title?: ReactNode;
	/** 필드들(사이 20px). */
	children: ReactNode;
}

/** 속성 패널의 필드 묶음: 작은 흐린 이름, 12px 아래 필드들. 패널이 묶음 사이 24px을 둔다. */
export function PropertyGroup({ title, children }: PropertyGroupProps) {
	const titleId = useId();
	return (
		<section className="mt-property-group" aria-labelledby={title !== undefined ? titleId : undefined}>
			{title !== undefined && (
				<h3 className="mt-property-group-title" id={titleId}>
					{title}
				</h3>
			)}
			<div className="mt-property-group-body">{children}</div>
		</section>
	);
}
