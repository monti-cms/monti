import { Button, SourceBlock, SourceDiff } from "@monti-cms/ui";
import { memo, type ReactNode, useMemo } from "react";
import type { Block, Doc } from "../../../data/types.ts";
import { useMediaLibrary, useMediaRef } from "../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../../../shared/ui/reading-doc.tsx";
import { comparableText, readableDoc } from "../model/source-doc.ts";
import { diffWords } from "../model/text-diff.ts";

/** 떼어 낸 원문 블록 하나(`readableDoc`을 거친 것). 번역을 치는 동안 다시 그리지 않는다. */
export const SourceContent = memo(function SourceContent({ block }: { block: Block }) {
	const { item } = useMediaRef(block.attrs?.mediaId);
	const doc = useMemo(() => ({ blocks: [block] }), [block]);
	return <ReadingDoc compact doc={doc} media={item ? [item] : []} idPrefix={`source-${block.id}-`} />;
});

/** 두 글의 비교. 글이 같으면(서식 · 그림만 바뀜) 앞뒤 모습을 나란히 보인다. */
export function SourceChange({ before, after }: { before: Block; after: Block }) {
	const m = useMessages();
	const [was, now] = [comparableText(before), comparableText(after)];
	if (was !== now) return <SourceDiff parts={diffWords(was, now)} />;
	const readable = ({ blocks }: Doc) =>
		readableDoc({ blocks }).blocks.map((block) => <SourceContent key={block.id} block={block} />);
	return (
		<div className="flex flex-col gap-2">
			<span className="text-ink-soft text-type-caption">{m.editor.translation.before}</span>
			{readable({ blocks: [before] })}
			<span className="text-ink-soft text-type-caption">{m.editor.translation.after}</span>
			{readable({ blocks: [after] })}
		</div>
	);
}

/** 원문이나 확인 상태를 읽지 못했다는 안내와 `다시 시도`. 원문 칸과 상세 패널이 함께 쓴다. */
export function SourceLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<div role="alert" className="flex items-center justify-between gap-3 rounded-control bg-fill py-2 ps-3 pe-2">
			<p className="m-0 text-ink-soft text-type-menu">{m.editor.translation.loadErrorTitle}</p>
			<Button variant="secondary" size="sm" onClick={onRetry}>
				{m.list.retry}
			</Button>
		</div>
	);
}

/** 원문 칸 맨 위의 제목 글. */
export const SourceTitle = ({ children }: { children: ReactNode }) => (
	<span className="font-semibold text-type-title">{children}</span>
);

/** 확인 상태 없이 읽기만 하는 원문: 아직 번역하지 않은 언어와, 상태를 읽지 못했을 때. */
export function PlainSource({ title, body }: { title: string; body: Doc | undefined }) {
	const m = useMessages();
	const { items } = useMediaLibrary();
	const media = useMemo(() => [...items.values()], [items]);
	const readable = useMemo(() => readableDoc(body ?? { blocks: [] }), [body]);
	const labels = { unseen: m.editor.translation.split.source };
	return (
		<>
			<SourceBlock state="unseen" labels={labels}>
				<SourceTitle>{title}</SourceTitle>
			</SourceBlock>
			{readable.blocks.length ? (
				<SourceBlock state="unseen" labels={labels}>
					<ReadingDoc compact doc={readable} media={media} idPrefix="source-" />
				</SourceBlock>
			) : null}
		</>
	);
}
