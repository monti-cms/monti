import type { Doc } from "@monti-cms/core";
import { type BlockRenderProps, MontiDoc, type RenderComponents, type RenderMedia } from "@monti-cms/render";

/** 그림: render의 `<figure>`에 관리자 캡션(`caption` 역할, 흐림). 미디어를 찾지 못한 그림은 대체 글만 남긴다. */
function ReadingImage({ attrs, media }: BlockRenderProps<{ alt?: string; caption?: string }>) {
	const alt = attrs.alt ?? "";
	return (
		<figure>
			{media === undefined ? (
				<span className="ma-reading-alt">{alt}</span>
			) : (
				<img src={media.url} alt={alt} width={media.width ?? undefined} height={media.height ?? undefined} />
			)}
			{attrs.caption ? <figcaption>{attrs.caption}</figcaption> : null}
		</figure>
	);
}

/**
 * 관리자가 render에 주는 components 맵. 관리자 모양이 필요한 블록만 덮고, 나머지(사이트의 맞춤 블록 포함)는 render의
 * 기본 시맨틱 HTML에 맡긴다. 타이포는 `reading.css`가 토큰의 `reading` 역할로 입힌다.
 */
const adminComponents: RenderComponents = { image: ReadingImage };

export interface ReadingDocProps {
	doc: Doc;
	media?: readonly RenderMedia[];
	/** 한 화면에 본문이 둘 이상일 때(충돌 비교, 번역 비교) 제목 id가 겹치지 않게. */
	idPrefix?: string;
	/** 각주에서 본문으로 돌아가는 링크의 이름. */
	backLabel?: string;
	/** 관리자 모양 위에 더 덮을 블록(편집기의 제안 표시 등). */
	components?: RenderComponents;
}

/** 읽기 전용 본문(미리보기, 휴지통 · 비교의 본문): render가 그리고 관리자 토큰으로 읽기 타이포를 입힌다. */
export function ReadingDoc({ doc, media, idPrefix, backLabel, components }: ReadingDocProps) {
	return (
		<div className="ma-reading">
			<MontiDoc
				doc={doc}
				media={media === undefined ? undefined : [...media]}
				components={components === undefined ? adminComponents : { ...adminComponents, ...components }}
				idPrefix={idPrefix}
				footnoteBackLabel={backLabel}
			/>
		</div>
	);
}
