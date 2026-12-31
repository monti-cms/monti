"use client";

import type { EditorBlockViewProps } from "@monti-cms/admin";
import { Button, Icon } from "@monti-cms/ui";
import { File, PanelLeft, Plus, Star, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { filesOf, normalizePath } from "../../react/model/file-tree";
import {
	type CodeExplorerAttrs,
	explorerFiles,
	explorerTree,
	openedBy,
	useTreeToggle,
} from "../../react/ui/code-explorer";
import { FileTree } from "../../react/ui/file-tree";
import { InlineText } from "./inline-text";
import { ToolButton } from "./tool-button";
import { useShownChild } from "./use-shown-child";

const UNTITLED = "제목 없음";

/** 아직 없는 이름의 새 파일. */
function newFileName(paths: readonly string[]): string {
	const taken = new Set(paths.map(normalizePath));
	let count = paths.length + 1;
	while (taken.has(`file-${count}.ts`)) count += 1;
	return `file-${count}.ts`;
}

/** 본문에서 고치는 코드 탐색기. 트리에 넣지 못한 파일은 트리 아래에서 열어 경로를 고치고, 읽기만 할 때는 블로그처럼 탐색기 아래에 그대로 보인다. */
export function CodeExplorerEditor(props: EditorBlockViewProps<CodeExplorerAttrs>) {
	const { attrs, block, children, readOnly, childAt = null } = props;
	const { setAttrs, addChild, setChildAttrs, removeChild, focusChild } = props;
	const id = useId();
	const paths = explorerFiles(block).map(({ path }) => path);
	const { nodes, rejected } = explorerTree(block);
	const files = filesOf(nodes);
	/** 처음 열 파일로 정해 둔 자식. 경로가 같아도 트리에 들지 못한 자식은 아니다. */
	const defaultIndex = openedBy(files, attrs.open)?.index;

	/** 읽기만 할 때는 블로그처럼 코드가 있는 파일만 연다. */
	const openable = readOnly ? files.filter(({ selectable }) => selectable) : files;
	const first = openedBy(openable, attrs.open) ?? openable[0];

	const [picked, setPicked] = useState(childAt ?? first?.index ?? 0);
	const [before, setBefore] = useState(childAt);
	if (before !== childAt) {
		setBefore(childAt);
		if (childAt !== null) setPicked(childAt);
	}
	const visible = openable.find(({ index }) => index === picked) ?? first;
	const shown = readOnly ? (visible?.index ?? -1) : Math.min(picked, Math.max(0, paths.length - 1));
	const file = files.find(({ index }) => index === shown);
	const isDefault = shown === defaultIndex;
	const { isExpanded, isAuto, toggle } = useTreeToggle();
	/** 탐색기 아래에 그대로 보일 자식. */
	const below = readOnly ? rejected : [];
	const { ref, show } = useShownChild<HTMLDivElement>(shown, { kept: below, onReveal: setPicked });
	const frame = useRef<HTMLDivElement>(null);
	useEffect(() => {
		// 편집기가 누른 것을 받으면 블록을 고르고 초점을 본문으로 가져가, 트리에서 화살표 키를 쓸 수 없다.
		const tree = frame.current?.querySelector("[role=tree]");
		const keep = (event: Event) => event.stopPropagation();
		tree?.addEventListener("mousedown", keep);
		return () => tree?.removeEventListener("mousedown", keep);
	}, []);
	/** `index`번째 파일을 보이고 커서도 옮긴다. 숨은 파일에는 커서가 서지 못해 먼저 보인다. */
	const open = (index: number) => {
		show(index);
		setPicked(index);
		focusChild?.(index);
	};

	const rename = (title: string) =>
		title.trim() !== "" &&
		setChildAttrs?.(shown, { title }, isDefault ? { open: normalizePath(title) ?? undefined } : undefined) === true;
	const add = () => {
		if (addChild?.("codeBlock", { title: newFileName(paths), language: "ts" })) open(paths.length);
	};
	const remove = () => {
		if (removeChild?.(shown, isDefault ? { open: undefined } : undefined)) open(Math.max(0, shown - 1));
	};
	/** 트리의 파일이 아닌 자식: 넣지 못한 경로와 빈 폴더. */
	const loose = paths.flatMap((path, index) =>
		files.some((each) => each.index === index) ? [] : [{ path, index, isRejected: rejected.includes(index) }],
	);
	// 블로그도 트리에 넣은 것이 하나도 없으면 탐색기 없이 코드만 보인다.
	if (readOnly && nodes.length === 0) {
		return (
			<div ref={ref} className="monti-block monti-block-explorer">
				{children}
			</div>
		);
	}
	const treeLabel = isExpanded ? "파일 트리 접기" : "파일 트리 펼치기";
	return (
		<div className="monti-block monti-block-explorer">
			<div ref={frame} className="monti-block-explorer-frame" data-below={below.length > 0 || undefined}>
				<div className="monti-block-explorer-bar">
					<ToolButton
						icon={PanelLeft}
						label={treeLabel}
						expanded={isExpanded}
						controls={`${id}tree`}
						onClick={toggle}
					/>
					<div className="monti-block-explorer-path">
						{readOnly ? (
							file?.path
						) : (
							<InlineText
								key={shown}
								value={paths[shown] ?? ""}
								label="파일 경로"
								placeholder={UNTITLED}
								onCommit={rename}
							/>
						)}
					</div>
					{readOnly ? null : (
						<>
							<ToolButton
								icon={Star}
								label="처음 열 파일"
								pressed={isDefault}
								disabled={!file}
								onClick={() => file && setAttrs({ open: file.path })}
							/>
							{paths.length > 1 ? <ToolButton icon={Trash2} label="파일 삭제" onClick={remove} /> : null}
						</>
					)}
				</div>
				<FileTree
					id={`${id}tree`}
					nodes={nodes}
					shown={file?.path}
					onOpen={open}
					opensEmpty={!readOnly}
					hidden={!isExpanded}
					isAuto={isAuto}
					head={
						readOnly ? null : (
							<div className="monti-block-explorer-head">
								<span>파일</span>
								<ToolButton icon={Plus} label="파일 추가" onClick={add} />
							</div>
						)
					}
					foot={
						readOnly
							? null
							: loose.map(({ path, index, isRejected }) => (
									<div key={index} className="monti-block-explorer-loose">
										<Button
											variant={index === shown ? "secondary" : "quiet"}
											size="sm"
											title={isRejected ? "쓸 수 없는 경로" : undefined}
											aria-current={index === shown || undefined}
											onClick={() => open(index)}
										>
											<Icon icon={isRejected ? TriangleAlert : File} size="sm" />
											<span>{path || UNTITLED}</span>
										</Button>
									</div>
								))
					}
				/>
				<div ref={ref} className="monti-block-explorer-main">
					{children}
				</div>
			</div>
		</div>
	);
}
