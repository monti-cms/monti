import type { Doc } from "@monti-cms/core";
import {
	type BlockRenderProps,
	isSafeUrl,
	type MarkRenderProps,
	MontiDoc,
	type RenderComponents,
	type RenderMedia,
} from "@monti-cms/render";
import { type CSSProperties, useMemo } from "react";
import { useSiteBlocks } from "../lib/site-blocks.ts";
import { guardedComponents } from "./site-component.tsx";

/** 그림: render의 `<figure>`에 관리자 캡션(편집기 캡션 칸과 같은 `menu` 단계, 흐림). 미디어를 찾지 못한 그림은 대체 글만 남긴다. */
function ReadingImage({ attrs, media }: BlockRenderProps<{ alt?: string; caption?: string }>) {
	const alt = attrs.alt ?? "";
	return (
		<figure>
			{media === undefined ? (
				<span className="text-ink-soft">{alt}</span>
			) : (
				<img src={media.url} alt={alt} width={media.width ?? undefined} height={media.height ?? undefined} />
			)}
			{attrs.caption ? <figcaption className="mt-2 text-ink-soft text-type-menu">{attrs.caption}</figcaption> : null}
		</figure>
	);
}

/** 본문의 링크: 새 창으로 연다. 누른 자리에서 열면 관리자 화면을 떠나거나 해시 주소가 바뀐다. 위험한 주소는 render가 먼저 글로 푼다. */
function ReadingLink({ attrs, children }: MarkRenderProps<{ href: string }>) {
	return (
		<a href={attrs.href} target="_blank" rel="noreferrer">
			{children}
		</a>
	);
}

/** 본문의 파일: 링크처럼 새 창으로 연다. 위험한 주소면 이름만 남긴다. */
function ReadingFile({ attrs, media }: BlockRenderProps<{ url?: string; label?: string }>) {
	const url = media?.url ?? attrs.url;
	const href = isSafeUrl(url) ? url : undefined;
	const label = attrs.label || media?.filename || href;
	return (
		<div data-monti-file="">
			{href === undefined ? (
				label
			) : (
				<a href={href} target="_blank" rel="noopener noreferrer" download={media?.filename ?? true}>
					{label}
				</a>
			)}
		</div>
	);
}

/**
 * 표: 편집기의 표(`TableView`)처럼 감싼 칸이 둥근 바깥 테두리를 그리고 가로로 스크롤한다. 열 수(`--ma-table-cols`)로 좁은 칸에서도
 * 열마다 최소 폭을 지킨다.
 */
function ReadingTable({ attrs, children }: BlockRenderProps<{ rows?: unknown }>) {
	if (children === null) return null;
	const firstRow = Array.isArray(attrs.rows) ? attrs.rows.find(Array.isArray) : undefined;
	const cols = firstRow && firstRow.length > 0 ? firstRow.length : 1;
	return (
		<div className="ma-table-wrap">
			<table style={{ "--ma-table-cols": cols } as CSSProperties}>{children}</table>
		</div>
	);
}

/**
 * 관리자가 render에 주는 components 맵. 관리자 모양이 필요한 블록만 사이트의 컴포넌트보다 앞서 덮고, 나머지는 사이트의
 * 컴포넌트나 render의 기본 시맨틱 HTML에 맡긴다. 타이포는 `reading.css`가 Monti 토큰으로 입힌다.
 */
const adminComponents: RenderComponents = {
	image: ReadingImage,
	file: ReadingFile,
	link: ReadingLink,
	table: ReadingTable,
};

export interface ReadingDocProps {
	doc: Doc;
	media?: readonly RenderMedia[];
	/** 한 화면에 본문이 둘 이상일 때(충돌 비교, 번역 비교) 제목 id가 겹치지 않게. */
	idPrefix?: string;
	/** 각주에서 본문으로 돌아가는 링크의 이름. */
	backLabel?: string;
	/** 좁은 패널(288~340px)에서 읽을 때. 글자를 화면 본문 단계(14px)로 줄이고 한글 낱말 가운데에서 줄을 바꾸지 않는다. */
	compact?: boolean;
	/** 문단을 다르게 그릴 때(편집 화면의 고칠 수 있는 문단). 모듈 밖에서 한 번 만든 것을 준다. */
	paragraph?: RenderComponents["paragraph"];
	/** 제목을 다르게 그릴 때(편집 화면의 고칠 수 있는 제목). */
	heading?: RenderComponents["heading"];
	/** 코드 블록을 다르게 그릴 때(편집 화면의 고칠 수 있는 코드). */
	codeBlock?: RenderComponents["codeBlock"];
	/** 더하거나 다르게 그릴 블록 · 마크(비교 표시 등). 모듈 밖에서 한 번 만든 것을 준다. */
	components?: RenderComponents;
}

/**
 * 읽기 전용 본문(미리보기, 휴지통 · 비교의 본문): render가 그리고 관리자 토큰으로 읽기 타이포를 입힌다. 사이트가 관리자에 준 컴포넌트를
 * 물려받고, 관리자의 안전한 그림 · 파일 · 링크 · 표와 여기에 직접 준 것이 차례로 앞선다. 어느 것이든 그리지 못하면 그 블록만 안의 글로 남는다.
 */
export function ReadingDoc({
	doc,
	media,
	idPrefix,
	backLabel,
	compact = false,
	paragraph,
	heading,
	codeBlock,
	components: extra,
}: ReadingDocProps) {
	const { components: site } = useSiteBlocks();
	const components = useMemo(
		() =>
			guardedComponents({
				...site,
				...adminComponents,
				...(paragraph ? { paragraph } : {}),
				...(heading ? { heading } : {}),
				...(codeBlock ? { codeBlock } : {}),
				...extra,
			}),
		[site, paragraph, heading, codeBlock, extra],
	);
	return (
		<div className="ma-reading" data-compact={compact || undefined}>
			<MontiDoc
				doc={doc}
				media={media === undefined ? undefined : [...media]}
				components={components}
				idPrefix={idPrefix}
				footnoteBackLabel={backLabel}
			/>
		</div>
	);
}
