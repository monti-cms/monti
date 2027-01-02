"use client";

import { ChevronRight, File, Folder } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useRef, useState } from "react";
import { type LabelProps, labelOf } from "../labels";
import { ancestorsOf, type TreeFolder, type TreeNode } from "../model/file-tree";

/** 보이는 항목 하나와 그것이 든 폴더의 경로. */
interface Row {
	node: TreeNode;
	outer: string | undefined;
}

const rowsOf = (nodes: readonly TreeNode[], isOpen: (folder: TreeFolder) => boolean, outer?: string): Row[] =>
	nodes.flatMap((node) => [
		{ node, outer },
		...(node.kind === "folder" && isOpen(node) ? rowsOf(node.children, isOpen, node.path) : []),
	]);

export interface FileTreeProps extends LabelProps {
	id: string;
	nodes: readonly TreeNode[];
	/** 열린 파일의 경로. */
	shown: string | undefined;
	onOpen: (index: number) => void;
	/** 코드가 없는 파일도 열 수 있는지. */
	opensEmpty?: boolean;
	hidden?: boolean;
	/** 사용자가 여닫지 않아 화면 폭을 따르는지. */
	isAuto?: boolean;
	/** 트리 위아래에 더할 것. */
	head?: ReactNode;
	foot?: ReactNode;
}

/** 폴더와 파일의 트리. 화살표 키로 옮겨 다니고 Enter로 연다. */
export function FileTree(props: FileTreeProps) {
	const { id, nodes, shown, onOpen, opensEmpty = false, hidden, isAuto, head, foot } = props;
	const tree = useRef<HTMLDivElement>(null);
	const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
	/** 마지막으로 초점이 있던 항목. */
	const [cursor, setCursor] = useState(shown);
	const [before, setBefore] = useState(shown);
	if (before !== shown) {
		// 밖에서 다른 파일을 열면 그 파일이 든 폴더를 펼친다.
		setBefore(shown);
		setCursor(shown);
		const outer = ancestorsOf(shown ?? "");
		setClosed(new Set([...closed].filter((path) => !outer.includes(path))));
	}
	const isOpen = ({ path }: TreeFolder) => !closed.has(path);
	const rows = rowsOf(nodes, isOpen);
	const entry = [cursor, shown].find((path) => rows.some(({ node }) => node.path === path)) ?? rows[0]?.node.path;

	const toggle = ({ path }: TreeFolder) => {
		const next = new Set(closed);
		if (!next.delete(path)) next.add(path);
		setClosed(next);
	};
	const activate = (node: TreeNode) => {
		setCursor(node.path);
		if (node.kind === "folder") toggle(node);
		else if (node.selectable || opensEmpty) onOpen(node.index);
	};
	const itemOf = (target: EventTarget) => {
		const path = target instanceof Element ? target.closest<HTMLElement>("[data-path]")?.dataset.path : undefined;
		return rows.findIndex(({ node }) => node.path === path);
	};
	const focus = (row: Row | undefined) => {
		if (!row) return;
		setCursor(row.node.path);
		const items = [...(tree.current?.querySelectorAll<HTMLElement>("[role=treeitem]") ?? [])];
		items.find(({ dataset }) => dataset.path === row.node.path)?.focus();
	};
	/** 트리에서 쓰는 키면 `true`다. */
	const press = (key: string, at: number): boolean => {
		const row = rows[at];
		if (!row) return false;
		const { node, outer } = row;
		const isOpenFolder = node.kind === "folder" && isOpen(node);
		if (key === "ArrowDown") focus(rows[at + 1]);
		else if (key === "ArrowUp") focus(rows[at - 1]);
		else if (key === "Home") focus(rows[0]);
		else if (key === "End") focus(rows.at(-1));
		else if (key === "Enter" || key === " ") activate(node);
		else if (key === "ArrowRight") {
			if (node.kind === "folder" && !isOpenFolder) toggle(node);
			else if (isOpenFolder && node.children.length > 0) focus(rows[at + 1]);
		} else if (key === "ArrowLeft") {
			if (isOpenFolder) toggle(node);
			else focus(rows.find(({ node: { path } }) => path === outer));
		} else return false;
		return true;
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (press(event.key, itemOf(event.target))) event.preventDefault();
	};
	const onClick = ({ target }: MouseEvent) => {
		// 폴더 안의 빈 자리를 눌러도 폴더가 접히지 않게 이름 줄만 받는다.
		const row = target instanceof Element && target.closest("[data-row]") ? rows[itemOf(target)] : undefined;
		if (row) activate(row.node);
	};

	const item = (node: TreeNode): ReactNode => {
		const isFolder = node.kind === "folder";
		const isExpanded = isFolder && isOpen(node);
		const canOpen = isFolder || node.selectable || opensEmpty;
		return (
			<div
				key={node.path}
				role="treeitem"
				data-path={node.path}
				className="monti-block-files-item"
				aria-label={node.name}
				aria-expanded={isFolder ? isExpanded : undefined}
				aria-selected={isFolder ? undefined : node.path === shown}
				aria-disabled={canOpen ? undefined : true}
				tabIndex={node.path === entry ? 0 : -1}
			>
				<span data-row="" className="monti-block-files-row">
					{isFolder ? <ChevronRight aria-hidden="true" /> : null}
					{isFolder ? <Folder aria-hidden="true" /> : <File aria-hidden="true" />}
					<span>{node.name}</span>
				</span>
				{isExpanded && node.children.length > 0 ? <fieldset>{node.children.map(item)}</fieldset> : null}
			</div>
		);
	};
	return (
		<div id={id} className="monti-block-explorer-side" hidden={hidden} data-auto={isAuto || undefined}>
			{head}
			<div
				ref={tree}
				role="tree"
				aria-label={labelOf(props.labels, "fileTree")}
				className="monti-block-files"
				onKeyDown={onKeyDown}
				onClick={onClick}
			>
				{nodes.map(item)}
			</div>
			{foot}
		</div>
	);
}
