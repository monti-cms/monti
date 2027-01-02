import type { ComponentType, CSSProperties, ReactNode } from "react";
import { fontStyleCss } from "../../code/shape";
import type { CodeToken, Mark } from "../../code/types";
import type { BlockLabels, LabelProps } from "../labels";
import type { CodePiece } from "../model/code-view";

/** 여닫는 글자 효과를 그리는 컴포넌트. 서버에서 브라우저로 넘어가므로 JSON 값만 받는다. */
export interface CodeLeaves {
	Fold: ComponentType<{ open: boolean; pieces: CodePiece[] } & LabelProps>;
	Tip: ComponentType<{ note: string; number: number; pieces: CodePiece[] } & LabelProps>;
	/** 사이트가 더한 마크. 없으면 안의 조각만 그린다. */
	Site?: ComponentType<{ mark: Mark; children: ReactNode }>;
}

/** 두 테마의 색을 함께 담은 스타일. 어느 쪽을 쓸지는 `code.css`가 고른다. */
function tokenStyle({ light, dark, fontStyle }: CodeToken): CSSProperties {
	return {
		...(light ? { "--shiki-light": light } : {}),
		...(dark ? { "--shiki-dark": dark } : {}),
		...fontStyleCss(fontStyle),
	};
}

/** 가장 큰 줄 번호의 자릿수. 줄 번호 칸의 폭이 된다. */
export function digitsStyle(largest: number): CSSProperties {
	const style: CSSProperties & { "--monti-code-digits": number } = { "--monti-code-digits": String(largest).length };
	return style;
}

/** 색 조각 하나. */
export function CodeTokenText({ token }: { token: CodeToken }) {
	return (
		<span data-token="" style={tokenStyle(token)}>
			{token.text}
		</span>
	);
}

const TAGS = { bold: "strong", italic: "em", strike: "s", underline: "u" } as const;

/** 줄 안의 조각들을 그린다. */
export function drawPieces(pieces: readonly CodePiece[], leaves: CodeLeaves, labels?: BlockLabels): ReactNode[] {
	const { Fold, Tip, Site } = leaves;
	return pieces.map((piece, index) => {
		const key = String(index);
		if ("site" in piece) {
			const inner = drawPieces(piece.pieces, leaves, labels);
			return Site ? (
				<Site key={key} mark={piece.site}>
					{inner}
				</Site>
			) : (
				inner
			);
		}
		if (!("mark" in piece)) return <CodeTokenText key={key} token={piece} />;
		if (piece.mark === "codeFold") return <Fold key={key} open={piece.open} pieces={piece.pieces} labels={labels} />;
		if (piece.mark === "codeTip")
			return <Tip key={key} note={piece.note} number={piece.number} pieces={piece.pieces} labels={labels} />;
		const Tag = TAGS[piece.mark];
		return <Tag key={key}>{drawPieces(piece.pieces, leaves, labels)}</Tag>;
	});
}
