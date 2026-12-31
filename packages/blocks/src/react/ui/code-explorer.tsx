"use client";

import type { BlockRenderProps } from "@monti-cms/render";
import { Check, Copy, PanelLeft } from "lucide-react";
import { Children, type ReactNode, useEffect, useId, useState } from "react";
import type { z } from "zod";
import type { codeExplorer } from "../../blocks";
import { type BuiltTree, buildTree, filesOf, normalizePath, type TreeFile } from "../model/file-tree";
import { FileTree } from "./file-tree";
import { useNarrow } from "./use-narrow";

export type CodeExplorerAttrs = z.input<typeof codeExplorer.attrs>;
type ExplorerBlock = BlockRenderProps["block"];

/** 직계 자식마다의 경로(`title`)와 코드. */
export const explorerFiles = ({ children = [] }: ExplorerBlock) =>
	children.map(({ attrs, content = [] }) => ({
		path: typeof attrs?.title === "string" ? attrs.title : "",
		code: content.map((each) => (each.type === "text" ? each.text : "\n")).join(""),
	}));

/** 자식들의 트리. */
export const explorerTree = (block: ExplorerBlock): BuiltTree =>
	buildTree(explorerFiles(block).map(({ path, code }) => ({ path, hasCode: code !== "" })));

/** `open`이 가리키는 파일. 없거나 열 수 없으면 `undefined`다. */
export function openedBy(files: readonly TreeFile[], open: string | undefined): TreeFile | undefined {
	const path = normalizePath(open ?? "");
	return files.find((file) => file.path === path);
}

/** 파일 트리를 펼쳤는지. 손대기 전에는 화면 폭을 따르고, 폭이 넓거나 좁게 바뀌면 다시 따른다. */
export function useTreeToggle() {
	const isNarrow = useNarrow();
	const [picked, setPicked] = useState<boolean | null>(null);
	const [before, setBefore] = useState(isNarrow);
	if (before !== isNarrow) {
		setBefore(isNarrow);
		setPicked(null);
	}
	const isExpanded = picked ?? !isNarrow;
	return { isExpanded, isAuto: picked === null, toggle: () => setPicked(!isExpanded) };
}

/** 파일 트리를 여닫는 단추. */
function TreeToggle({ isExpanded, controls, onClick }: ExplorerToggleProps) {
	const label = isExpanded ? "파일 트리 접기" : "파일 트리 펼치기";
	return (
		<button
			type="button"
			className="monti-block-explorer-button"
			aria-label={label}
			title={label}
			aria-expanded={isExpanded}
			aria-controls={controls}
			onClick={onClick}
		>
			<PanelLeft aria-hidden="true" />
		</button>
	);
}

interface ExplorerToggleProps {
	isExpanded: boolean;
	/** 여닫는 트리의 `id`. */
	controls: string;
	onClick: () => void;
}

/** 누른 뒤 결과를 보이는 시간. */
const SHOWN = 1500;

/** 코드를 클립보드에 적는 단추. */
function CopyButton({ code }: { code: string }) {
	const [result, setResult] = useState<"복사했어요" | "복사하지 못했어요" | null>(null);
	useEffect(() => {
		if (result === null) return;
		const timer = setTimeout(() => setResult(null), SHOWN);
		return () => clearTimeout(timer);
	}, [result]);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(code);
			setResult("복사했어요");
		} catch {
			setResult("복사하지 못했어요");
		}
	};
	const CopyIcon = result === "복사했어요" ? Check : Copy;
	return (
		<>
			<span role="status" className="monti-block-explorer-copied">
				{result}
			</span>
			<button
				type="button"
				className="monti-block-explorer-button"
				aria-label="코드 복사"
				title="코드 복사"
				onClick={copy}
			>
				<CopyIcon aria-hidden="true" />
			</button>
		</>
	);
}

/** 여러 파일의 코드. 트리에 넣지 못한 파일은 탐색기 아래에 그대로 보인다. */
export function CodeExplorer({ attrs, block, children }: BlockRenderProps<CodeExplorerAttrs>) {
	const id = useId();
	const entries = explorerFiles(block);
	const { nodes, rejected } = explorerTree(block);
	const files = filesOf(nodes).filter(({ selectable }) => selectable);
	const [picked, setPicked] = useState<number | null>(null);
	const shown = files.find(({ index }) => index === picked) ?? openedBy(files, attrs.open) ?? files[0];
	const { isExpanded, isAuto, toggle } = useTreeToggle();
	const panels: ReactNode[] = [];
	Children.forEach(children, (each) => panels.push(each));
	return (
		<div className="monti-block monti-block-explorer">
			{nodes.length > 0 ? (
				<div className="monti-block-explorer-frame">
					<div className="monti-block-explorer-bar">
						<TreeToggle isExpanded={isExpanded} controls={`${id}tree`} onClick={toggle} />
						<span className="monti-block-explorer-path">{shown?.path}</span>
						{shown ? <CopyButton key={shown.index} code={entries[shown.index]?.code ?? ""} /> : null}
					</div>
					<FileTree
						id={`${id}tree`}
						nodes={nodes}
						shown={shown?.path}
						onOpen={setPicked}
						hidden={!isExpanded}
						isAuto={isAuto}
					/>
					<div className="monti-block-explorer-main">
						{files.map(({ path, index }) => (
							<section key={path} aria-label={path} hidden={index !== shown?.index}>
								{panels[index]}
							</section>
						))}
					</div>
				</div>
			) : null}
			{rejected.map((index) => panels[index])}
		</div>
	);
}
