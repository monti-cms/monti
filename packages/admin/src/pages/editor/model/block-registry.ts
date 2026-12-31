import type { BlockDefinition } from "@monti-cms/core";
import { decodeName, encodeName, isUsableName } from "./custom-names.ts";
import type { MarkRegistry } from "./mark-registry.ts";

// 사이트가 넘긴 맞춤 블록 정의에서 편집기가 다룰 수 있는 것만 고르고, 정의마다 겹치지 않는 편집 노드 이름을 준다.

type BlockHolds = BlockDefinition["holds"];

/** 편집기가 전용 노드로 다루는 맞춤 블록. `children`은 편집기 노드가 있는 허용 자식만 남긴 목록이다. */
export interface CustomBlock extends BlockDefinition {
	/** 다른 블록의 자식으로만 넣는 블록. `/` 메뉴에 두지 않는다. */
	childOnly: boolean;
}

export type BlockRegistry = ReadonlyMap<string, CustomBlock>;

export const NO_CUSTOM_BLOCKS: BlockRegistry = new Map();

/** 내장 블록이 되는 편집 노드. `listItem`과 `footnote`는 목록과 각주 자리 밖에 설 수 없어 자식으로 허용해도 담지 못한다. */
const BUILT_IN_NODES: Readonly<Record<string, string | null>> = {
	paragraph: "paragraph",
	heading: "heading",
	codeBlock: "codeBlock",
	footnote: null,
	bulletList: "bulletList",
	orderedList: "orderedList",
	checklist: "taskList",
	listItem: null,
	quote: "blockquote",
	divider: "horizontalRule",
	image: "image",
	file: "file",
	table: "table",
};

export const isBuiltInBlock = (type: string): boolean => Object.hasOwn(BUILT_IN_NODES, type);

const isUsableType = (type: unknown): type is string => isUsableName(type) && !isBuiltInBlock(type);

/** 허용 자식 중 편집기 노드가 있는 것만 남긴 정의들. 담을 수 있는 자식이 없어진 정의를 빼면 그것만 담던 정의도 빠진다. */
function withKnownChildren(definitions: ReadonlyMap<string, BlockDefinition>): Map<string, BlockDefinition> {
	const known = new Map(definitions);
	const canHold = (type: string) => known.has(type) || Boolean(isBuiltInBlock(type) && BUILT_IN_NODES[type]);
	let size: number;
	do {
		size = known.size;
		for (const [type, { children }] of known) if (children && !children.some(canHold)) known.delete(type);
	} while (known.size < size);
	return new Map(
		[...known].map(([type, each]) => [
			type,
			each.children ? { ...each, children: [...new Set(each.children)].filter(canHold) } : each,
		]),
	);
}

export type BlockDefinitions = ReadonlyMap<string, BlockDefinition>;

/** 사이트가 등록한 정의 모두, `type`으로 찾게. 편집기가 전용 노드로 다루지 않는 것도 붙여넣을 때 속성을 검사한다. */
export const blockDefinitions = (definitions: readonly BlockDefinition[] = []): BlockDefinitions =>
	new Map(definitions.filter(({ type }) => !isBuiltInBlock(type)).map((each) => [each.type, each]));

/** 정의 목록을 편집기가 쓸 묶음으로 바꾼다. 같은 `type`이면 core처럼 뒤 정의를 쓴다. */
export function blockRegistry(definitions: readonly BlockDefinition[] = []): BlockRegistry {
	const usable = definitions.filter(({ type }) => isUsableType(type));
	const known = withKnownChildren(new Map(usable.map((each) => [each.type, each])));
	const isChild = (type: string) =>
		[...known.values()].some((each) => each.type !== type && each.children?.includes(type));
	return new Map([...known].map(([type, each]) => [type, { ...each, childOnly: isChild(type) }]));
}

/** 사이트가 등록한 맞춤 블록과 맞춤 마크. */
export interface SiteRegistry {
	blocks: BlockRegistry;
	marks: MarkRegistry;
}

/** 편집기 스키마를 정하는 것만 담은 글. 같으면 편집기를 새로 만들지 않아도 된다. */
export const schemaKeyOf = ({ blocks, marks }: SiteRegistry): string =>
	JSON.stringify([
		[...blocks.values()].map(({ type, holds, children }) => [type, holds, children ?? null]).sort(),
		[...marks.values()].map(({ type, scope = "prose" }) => [type, scope]).sort(),
	]);

const PREFIX: Readonly<Record<BlockHolds, string>> = {
	text: "customText_",
	blocks: "customBlocks_",
	nothing: "customLeaf_",
};

/** 맞춤 블록의 편집 노드 이름. */
export const customNodeName = ({ type, holds }: Pick<BlockDefinition, "type" | "holds">): string =>
	PREFIX[holds] + encodeName(type);

/** 편집 노드 이름이 가리키는 맞춤 블록. 맞춤 블록의 노드가 아니면 `null`이다. */
export function customNodeOf(name: string): { type: string; holds: BlockHolds } | null {
	const found = (Object.entries(PREFIX) as [BlockHolds, string][]).find(([, prefix]) => name.startsWith(prefix));
	if (!found) return null;
	const [holds, prefix] = found;
	return { type: decodeName(name.slice(prefix.length)), holds };
}

/** 허용 자식 하나의 편집 노드 이름. */
export function childNodeName(registry: BlockRegistry, type: string): string | null {
	const custom = registry.get(type);
	return custom ? customNodeName(custom) : isBuiltInBlock(type) ? (BUILT_IN_NODES[type] ?? null) : null;
}

/** 편집 노드 이름이 가리키는 Monti 블록의 `type`. 블록이 아니면(문서) `null`이다. */
export function blockTypeOf(name: string): string | null {
	if (name === "taskItem" || name === "listItem") return "listItem";
	const builtIn = Object.entries(BUILT_IN_NODES).find(([, node]) => node === name);
	return builtIn?.[0] ?? customNodeOf(name)?.type ?? null;
}
