// 번역 스토리 전용 시안 조각: SourceSplit · SourceBlock 스토리와 Overview/Translation이 같은 원문을 쓴다. 부품 코드는 이 파일을 가져오지 않는다.

import { fn } from "storybook/test";
import { SourceDiff } from "../foundation.ts";
import { SourceBlock } from "../patterns/source-block.tsx";

const TITLE = "API 키 넣기";
export const PARAGRAPHS = [
	"Monti가 모델을 부르려면 API 키가 있어야 한다. 키는 관리자 화면의 설정에서 만든다.",
	"만든 키는 한 번만 보인다. 바로 서버의 환경 변수에 넣고 다시 시작한다.",
	"키가 새어 나갔다면 그 키를 지우고 새로 만든다. 지운 키로는 더 부를 수 없다.",
	"여러 사람이 함께 쓰는 서버라면 키마다 이름을 붙여 누가 쓰는지 알 수 있게 한다.",
];

/** 원문 칸의 제목 블록. 본문 제목은 필드라 `확인`만 있다. */
export function TitleBlock({ state = "unseen" }: { state?: "unseen" | "seen" }) {
	return (
		<SourceBlock state={state} onConfirm={fn()}>
			<span className="font-semibold text-type-title">{TITLE}</span>
		</SourceBlock>
	);
}

/** 방금 언어를 더해 모든 블록이 아직 확인 안 한 원문 칸. */
export function FreshSource() {
	return (
		<>
			<TitleBlock />
			{PARAGRAPHS.map((text) => (
				<SourceBlock key={text} state="unseen" onLink={fn()} linkTarget="Monti needs an API key…" onExclude={fn()}>
					{text}
				</SourceBlock>
			))}
		</>
	);
}

/** 번역하던 글: 제목은 확인했고, 본문은 연결 · 커서 · 원문 바뀜(지금 글, 비교는 카드) · 제외 · 지워진 연결 · 확인 안 함이 섞여 있다. */
export function MixedSource() {
	const [first, second, third, fourth] = PARAGRAPHS;
	return (
		<>
			<TitleBlock state="seen" />
			<SourceBlock state="seen" onReset={fn()}>
				{first}
			</SourceBlock>
			<SourceBlock state="seen" active onReset={fn()}>
				{second}
			</SourceBlock>
			<SourceBlock
				state="outdated"
				onConfirm={fn()}
				diff={
					<SourceDiff
						parts={[
							{ text: "키가 새어 나갔다면 그 키를 " },
							{ text: "지우고", change: "removed" },
							{ text: "바로 끄고", change: "added" },
							{ text: " 새로 만든다." },
						]}
					/>
				}
			>
				키가 새어 나갔다면 그 키를 바로 끄고 새로 만든다.
			</SourceBlock>
			<SourceBlock state="seen" excluded onReset={fn()}>
				{third}
			</SourceBlock>
			<SourceBlock state="outdated" reason="missing" onLink={fn()} onExclude={fn()}>
				{fourth}
			</SourceBlock>
			<SourceBlock state="unseen" onLink={fn()} linkTarget="Name each key…" onExclude={fn()}>
				마지막으로, 쓰지 않는 키는 석 달마다 정리한다.
			</SourceBlock>
		</>
	);
}
