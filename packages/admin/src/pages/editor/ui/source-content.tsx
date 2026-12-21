import { isSafeUrl } from "@monti-cms/render";
import {
	Button,
	CodeBlock,
	CodeBlockActions,
	CodeBlockCopyButton,
	CodeBlockHeader,
	CodeBlockLanguage,
	FileBlockCard,
	FootnoteItem,
	FootnoteList,
	SourceBlock,
	SourceDiff,
} from "@monti-cms/ui";
import { memo, type ReactNode, useMemo } from "react";
import type { Block, Doc } from "../../../data/types.ts";
import { mediaMetaText } from "../../../entities/media/model/media-file.ts";
import { useMediaLibrary, useMediaRef } from "../../../entities/media/ui/media-library.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { ReadingDoc } from "../../../shared/ui/reading-doc.tsx";
import { numberFootnotes } from "../model/footnotes.ts";
import { comparableText, readableDoc } from "../model/source-doc.ts";
import { diffWords } from "../model/text-diff.ts";

/** 원문 코드 블록을 에디터(`CodeView`)와 동일한 `CodeBlock` 부품으로 그린다. */
function SourceCodeBlock({ block }: { block: Block }) {
	const m = useMessages().editor.code;
	const language = typeof block.attrs?.language === "string" ? block.attrs.language : "";
	const code = (block.content ?? [])
		.map((inline) => (inline.type === "text" ? inline.text : inline.type === "hardBreak" ? "\n" : ""))
		.join("");
	return (
		<div data-monti-code="">
			<CodeBlock>
				<CodeBlockHeader>
					<CodeBlockLanguage readOnly value={language} placeholder={m.language} aria-label={m.language} />
					<CodeBlockActions>
						<CodeBlockCopyButton value={code} label={m.copy} copiedLabel={m.copied} />
					</CodeBlockActions>
				</CodeBlockHeader>
				<pre className="scroll-fade-end m-0 overflow-x-auto p-3 font-mono text-type-control">
					<code>{code}</code>
				</pre>
			</CodeBlock>
		</div>
	);
}

/** 원문 파일 블록을 에디터(`FileView`)와 동일한 `FileBlockCard` 부품으로 그린다. 안전한 주소면 새 창으로 연다. */
function SourceFileBlock({ block }: { block: Block }) {
	const m = useMessages();
	const { item } = useMediaRef(block.attrs?.mediaId);
	const label = typeof block.attrs?.label === "string" ? block.attrs.label.trim() : "";
	const rawUrl = item?.url ?? (typeof block.attrs?.url === "string" ? block.attrs.url : "");
	const href = isSafeUrl(rawUrl) ? rawUrl : undefined;
	const name = label || item?.filename || href || m.editor.file.label;
	const meta = item ? mediaMetaText(item) : null;
	const card = <FileBlockCard name={name} meta={meta} />;
	if (!href) return card;
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			download={item?.filename ?? true}
			className="block rounded-control text-inherit no-underline"
		>
			{card}
		</a>
	);
}

/** 떼어 낸 원문 블록 하나(`readableDoc`을 거친 것). 에디터와 동일한 시각 부품과 prose 타이포를 공유한다. */
export const SourceContent = memo(function SourceContent({ block, prose = true }: { block: Block; prose?: boolean }) {
	const { item } = useMediaRef(block.attrs?.mediaId);
	const doc = useMemo(() => ({ blocks: [block] }), [block]);
	if (block.type === "codeBlock") return <SourceCodeBlock block={block} />;
	if (block.type === "file") return <SourceFileBlock block={block} />;
	const reading = <ReadingDoc compact doc={doc} media={item ? [item] : []} idPrefix={`source-${block.id}-`} />;
	return prose ? <div className="ma-source-prose">{reading}</div> : reading;
});

/** 두 글의 비교. 글이 같으면(서식 · 그림만 바뀜) 앞뒤 모습을 2단 카드로 나란히 보인다. */
export function SourceChange({ before, after }: { before: Block; after: Block }) {
	const m = useMessages();
	const [was, now] = [comparableText(before), comparableText(after)];
	if (was !== now) {
		return (
			<SourceDiff
				parts={diffWords(was, now)}
				labels={{ before: m.editor.translation.before, after: m.editor.translation.after }}
			/>
		);
	}
	const readable = ({ blocks }: Doc) =>
		readableDoc({ blocks }).blocks.map((block) => <SourceContent key={block.id} block={block} />);
	return (
		<div className="flex flex-col overflow-hidden rounded-control border border-line-soft">
			<div className="flex flex-col gap-1.5 bg-fill px-3 py-2">
				<span className="font-semibold text-ink-soft text-type-caption">{m.editor.translation.before}</span>
				{readable({ blocks: [before] })}
			</div>
			<div className="flex flex-col gap-1.5 border-line-soft border-t bg-block px-3 py-2">
				<span className="font-semibold text-ink-soft text-type-caption">{m.editor.translation.after}</span>
				{readable({ blocks: [after] })}
			</div>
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
	const sourceDoc = useMemo(() => body ?? { blocks: [] }, [body]);
	const { numbers } = useMemo(() => numberFootnotes(sourceDoc), [sourceDoc]);
	const readable = useMemo(() => readableDoc(sourceDoc), [sourceDoc]);
	const { mainBlocks, footnotes } = useMemo(() => {
		const rawTypes = new Map(sourceDoc.blocks.map((block) => [block.id, block.type]));
		const main: Block[] = [];
		const notes: Block[] = [];
		for (const block of readable.blocks) {
			if (rawTypes.get(block.id) === "footnote") notes.push(block);
			else main.push(block);
		}
		return { mainBlocks: main, footnotes: notes };
	}, [sourceDoc, readable]);
	const labels = { unseen: m.editor.translation.split.source };
	return (
		<>
			<SourceBlock state="unseen" align="title" labels={labels}>
				<SourceTitle>{title}</SourceTitle>
			</SourceBlock>
			{mainBlocks.length || footnotes.length ? (
				<SourceBlock state="unseen" labels={labels}>
					<div className="flex flex-col gap-4">
						{mainBlocks.length ? (
							<div className="ma-source-prose">
								<ReadingDoc compact doc={{ blocks: mainBlocks }} media={media} idPrefix="source-" />
							</div>
						) : null}
						{footnotes.length ? (
							<FootnoteList label={m.editor.footnote.label}>
								{footnotes.map((block) => (
									<FootnoteItem key={block.id} number={numbers.get(block.id)} readOnly>
										<SourceContent block={block} prose={false} />
									</FootnoteItem>
								))}
							</FootnoteList>
						) : null}
					</div>
				</SourceBlock>
			) : null}
		</>
	);
}
