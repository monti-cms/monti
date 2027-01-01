// 번역 스토리 전용 시안 조각: SourceSplit · SourceMargin · DocumentCanvas 스토리와 Overview/Translation이 같은 원문을 쓴다. 부품 코드는 이 파일을 가져오지 않는다.

import { type ReactNode, useState } from "react";
import { fn } from "storybook/test";
import { SourceDiff } from "../foundation.ts";
import { cn } from "../lib/utils.ts";
import { DocumentCanvas } from "../patterns/document-canvas.tsx";
import { SourceMargin, type TranslationState } from "../patterns/source-margin.tsx";

const TITLE = "API 키 넣기";
export const PARAGRAPHS = [
	"Monti가 모델을 부르려면 API 키가 있어야 한다. 키는 관리자 화면의 설정에서 만든다.",
	"만든 키는 한 번만 보인다. 바로 서버의 환경 변수에 넣고 다시 시작한다.",
	"키가 새어 나갔다면 그 키를 지우고 새로 만든다. 지운 키로는 더 부를 수 없다.",
	"여러 사람이 함께 쓰는 서버라면 키마다 이름을 붙여 누가 쓰는지 알 수 있게 한다.",
];

/** 원문 블록 하나의 시안: 상태와 원문 글. */
interface Row {
	state: TranslationState;
	excluded?: boolean;
	active?: boolean;
	linking?: boolean;
	diff?: ReactNode;
	text: string;
}

const [FIRST, SECOND, THIRD, FOURTH] = PARAGRAPHS as [string, string, string, string];

/** 방금 언어를 더해 모든 블록이 아직 확인 안 한 원문. */
const FRESH: Row[] = PARAGRAPHS.map((text) => ({ state: "unseen", text }));

/** 번역하던 글: 본문은 연결 · 커서 · 원문 바뀜(지금 글, 비교는 카드) · 제외 · 잇는 중 · 확인 안 함이 섞여 있다. */
const MIXED: Row[] = [
	{ state: "seen", text: FIRST },
	{ state: "seen", active: true, text: SECOND },
	{
		state: "outdated",
		text: "키가 새어 나갔다면 그 키를 바로 끄고 새로 만든다.",
		diff: (
			<SourceDiff
				parts={[
					{ text: "키가 새어 나갔다면 그 키를 " },
					{ text: "지우고", change: "removed" },
					{ text: "바로 끄고", change: "added" },
					{ text: " 새로 만든다." },
				]}
			/>
		),
	},
	{ state: "seen", excluded: true, text: THIRD },
	{ state: "unseen", linking: true, text: FOURTH },
	{ state: "unseen", text: "마지막으로, 쓰지 않는 키는 석 달마다 정리한다." },
];

/** 상태마다 서는 단추의 콜백. 본문 블록은 연결 · 제외 · 기록 지우기 · 확인을 모두 받는다. */
const rowActions = (state: TranslationState) =>
	state === "unseen" ? { onLink: fn(), onExclude: fn() } : state === "seen" ? { onReset: fn() } : { onConfirm: fn() };

/**
 * 글 뒤에 까는 강조 면(커서가 있는 블록 `fill`, 잇는 중 `selected` + 1px `primary` 테두리). 글 상자 밖으로 가로 10px · 세로 6px
 * 넓게 깔려, 면이 있든 없든 글의 자리가 움직이지 않는다. 감싸는 글은 `relative isolate`다. 번역 칸 시안도 같은 면을 쓴다.
 */
export function ProseFace({ linking = false }: { linking?: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"pointer-events-none absolute -inset-x-2.5 -inset-y-1.5 -z-1 rounded-control",
				linking ? "bg-selected ring-1 ring-primary" : "bg-fill",
			)}
		/>
	);
}

/**
 * 원문 칸 시안: 번역 칸과 같은 `DocumentCanvas`에 원문 제목과 본문을 세우고, 블록마다 왼쪽 여백에 `SourceMargin`을 단다.
 * 블록을 가리키면 그 여백의 숨은 단추가 드러나고(`revealed`), `바뀜` 카드는 원문 글에 붙는다(`anchor`).
 */
function SourcePane({ title, rows }: { title: "unseen" | "seen"; rows: Row[] }) {
	const [titleHovered, setTitleHovered] = useState(false);
	return (
		<DocumentCanvas
			gutter="source"
			meta={<span className="min-w-0 truncate">원문 · 한국어</span>}
			title={
				<h1
					className="relative isolate break-keep text-type-prose-h1"
					onPointerEnter={() => setTitleHovered(true)}
					onPointerLeave={() => setTitleHovered(false)}
				>
					{TITLE}
				</h1>
			}
			titleGutter={<SourceMargin state={title} revealed={titleHovered} onConfirm={fn()} />}
		>
			<div className="flex flex-col gap-4">
				{rows.map((row) => (
					<SourceRow key={row.text} row={row} />
				))}
			</div>
		</DocumentCanvas>
	);
}

/**
 * 원문 본문 블록 하나와 그 왼쪽 여백. 제목 여백과 같이 글 왼쪽 10px에 서고, 높이는 글 첫 줄(22px)이라 단추가 첫 줄 가운데에 선다.
 * 강조 면은 글 뒤에 깔려(`ProseFace`) 글이 번역 칸의 글과 같은 자리에 선다.
 */
function SourceRow({ row }: { row: Row }) {
	const { state, excluded = false, active = false, linking = false, diff, text } = row;
	const seen = state === "seen";
	const [prose, setProse] = useState<HTMLParagraphElement | null>(null);
	const [hovered, setHovered] = useState(false);
	return (
		<div className="relative" onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
			<div className="absolute end-full top-0 me-2.5 h-5.5">
				<SourceMargin
					state={state}
					excluded={excluded}
					linking={linking}
					revealed={hovered}
					anchor={prose}
					diff={diff}
					{...rowActions(state)}
				/>
			</div>
			<p
				ref={setProse}
				className={cn(
					"relative isolate text-type-body",
					seen && !active ? "text-ink-soft" : "text-ink",
					seen && excluded && "opacity-60",
				)}
			>
				{active || linking ? <ProseFace linking={linking} /> : null}
				{text}
			</p>
		</div>
	);
}

/** 방금 언어를 더해 모든 블록이 아직 확인 안 한 원문 칸. */
export function FreshSourcePane() {
	return <SourcePane title="unseen" rows={FRESH} />;
}

/** 번역하던 글의 원문 칸: 제목은 확인했고, 본문은 여러 상태가 섞여 있다. */
export function MixedSourcePane() {
	return <SourcePane title="seen" rows={MIXED} />;
}
