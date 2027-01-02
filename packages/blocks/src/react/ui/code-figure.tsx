import { ChevronRight, Folder } from "lucide-react";
import { codeLineId, nameToken } from "../../code/links";
import type { CodeToken, ResolvedCodeBlock } from "../../code/types";
import { type BlockLabels, type LabelProps, labelOf } from "../labels";
import { type CodeLineView, type CodePart, type CodeView, codeViewOf } from "../model/code-view";
import { CodeFold, CodeTip } from "./code-leaves";
import { type CodeLeaves, digitsStyle, drawPieces } from "./code-pieces";
import { CopyButton } from "./copy-button";

// 이 파일의 함수는 상태도 효과도 쓰지 않아 서버 컴포넌트에서도 그대로 그린다. 여닫고 복사하는 잎에는 JSON 값만 넘긴다.

const LEAVES: CodeLeaves = { Fold: CodeFold, Tip: CodeTip };

/** 그리는 코드 블록이 문서의 어디에 있는지. */
interface CodePlace {
	block: string;
	/** 한 페이지의 여러 문서를 가르는 이름. */
	scope?: string;
}

/** 앵커가 시작하는 줄의 `id`. 문서를 가르는 이름이 있으면 앞에 붙인다. */
const lineId = ({ block, scope }: CodePlace, anchor: string) =>
	[...(scope ? [scope] : []), codeLineId(block, anchor)].join("--");

interface LineContext extends LabelProps {
	view: CodeView;
	place: CodePlace;
	isNumbered: boolean;
}

function drawLine(line: CodeLineView, { view, place, isNumbered, labels }: LineContext) {
	const { number, effects, anchors, opens, pieces } = line;
	return (
		<span
			key={number}
			id={opens === "" ? undefined : lineId(place, opens)}
			className="monti-block-code-line"
			data-line={isNumbered ? number : undefined}
			data-effect={effects.join(" ") || undefined}
			data-anchor={anchors.map(nameToken).join(" ") || undefined}
		>
			{drawPieces(pieces, LEAVES, labels)}
			{number < view.lineCount ? "\n" : null}
		</span>
	);
}

function drawPart(part: CodePart, context: LineContext) {
	if ("number" in part) return drawLine(part, context);
	return (
		<details key={part.head.number} className="monti-block-code-collapse" open={part.open}>
			<summary>
				<ChevronRight aria-hidden="true" className="monti-block-code-collapse-icon" />
				{drawLine(part.head, context)}
			</summary>
			{part.rest.map((each) => drawPart(each, context))}
		</details>
	);
}

/** 파일 경로를 폴더와 굵은 파일 이름으로 나눈 제목. */
function drawTitle(title: string) {
	const [name, ...folders] = title.split("/").reverse();
	return (
		<figcaption className="monti-block-code-title">
			<Folder aria-hidden="true" />
			<span>
				{folders.reverse().map((folder) => `${folder}/`)}
				<strong>{name}</strong>
			</span>
		</figcaption>
	);
}

/** 터치 기기에서 보이는, 번호를 붙인 설명 목록. */
const drawNotes = (notes: readonly string[], labels?: BlockLabels) => (
	<ol aria-label={labelOf(labels, "codeNotes")} className="monti-block-code-notes">
		{notes.map((note) => (
			<li key={note}>{note}</li>
		))}
	</ol>
);

/** 코드 블록의 모양. `painted`는 하이라이터가 칠한 줄들이고, 없으면 색 없이 그린다. */
export function drawCode(
	source: ResolvedCodeBlock,
	place: CodePlace,
	painted?: readonly CodeToken[][],
	labels: BlockLabels = {},
) {
	const view = codeViewOf(source, painted);
	const context = { view, place, isNumbered: source.lineNumbers, labels };
	return (
		<figure className="monti-block monti-block-code" data-code-block={place.block} data-code-scope={place.scope}>
			{source.title ? drawTitle(source.title) : null}
			<div className="monti-block-code-copy">
				<CopyButton code={source.code} labels={labels} />
			</div>
			<pre className="monti-block-code-pre">
				<code style={source.lineNumbers ? digitsStyle(view.lineCount) : undefined}>
					{view.parts.map((part) => drawPart(part, context))}
				</code>
			</pre>
			{view.notes.length > 0 ? drawNotes(view.notes, labels) : null}
		</figure>
	);
}
