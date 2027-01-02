import type { Block } from "../../../data/types.ts";
import { cellText, plainText, rowsOf } from "../../../entities/entry/model/blocks.ts";

// `확인할 일`에서 본문 블록을 부르는 말: 어떤 블록인지(`본문 · 이미지`)와, 있으면 그 블록의 글.

/** 안의 문단을 제 이름으로 부르는 블록. */
const CONTAINERS = ["quote", "checklist", "bulletList", "orderedList"] as const;
/** 블록 넣기 메뉴에 제 이름이 있는 블록. 제목은 단계마다 이름이 달라 따로 부른다. */
const NAMED = [...CONTAINERS, "table", "codeBlock", "image", "file", "footnote"] as const;

type NamedType = (typeof NAMED)[number];

/** 블록과, 그 블록을 담은 가장 가까운 인용 · 목록의 종류. 맨 바깥 블록이면 `container`가 없다. */
interface PlacedBlock {
	block: Block;
	container?: string;
}

/** 화면 언어로 적은 이름들. `items`는 블록 넣기 메뉴의 이름을 그대로 쓴다. */
interface BodyBlockNames {
	body: string;
	heading: (level: number) => string;
	items: Record<NamedType, string>;
}

const isContainer = (type: string) => CONTAINERS.some((name) => name === type);

/** 블록 트리의 모든 블록을 `id`로. 목록 항목(`listItem`)은 이름이 없어 바깥 목록의 종류를 물려준다. */
export function placedBlocks(
	blocks: readonly Block[],
	container?: string,
	found = new Map<string, PlacedBlock>(),
): Map<string, PlacedBlock> {
	for (const block of blocks) {
		found.set(block.id, { block, container });
		placedBlocks(block.children ?? [], isContainer(block.type) ? block.type : container, found);
	}
	return found;
}

/** 블록 종류의 이름. 제 종류에 이름이 없으면(문단 등) 담은 인용 · 목록의 이름이고, 그것도 없으면 `undefined`다. */
function kindName({ block, container }: PlacedBlock, { heading, items }: BodyBlockNames): string | undefined {
	if (block.type === "heading") return heading(Number(block.attrs?.level ?? 2));
	const named = NAMED.find((name) => name === block.type) ?? NAMED.find((name) => name === container);
	return named && items[named];
}

/** 앞뒤 빈칸을 뺀 글 가운데 비어 있지 않은 첫 글. 글자가 아닌 값은 건너뛴다. */
const firstText = (values: readonly unknown[]): string | undefined =>
	values.map((value) => (typeof value === "string" ? value.trim() : "")).find((text) => text !== "");

const firstAttr = ({ attrs }: Block, keys: readonly string[]) => firstText(keys.map((key) => attrs?.[key]));

/** 블록에서 사람이 쓴 글. 없으면 `undefined`다. 표는 비어 있지 않은 첫 칸, 코드는 비어 있지 않은 첫 줄이다. */
function writtenText(block: Block): string | undefined {
	if (block.type === "image") return firstAttr(block, ["caption", "alt"]);
	// 저장하는 파일 이름은 `label`이다. `name` · `filename`은 다른 도구가 넣은 본문에 있을 수 있다.
	if (block.type === "file") return firstAttr(block, ["label", "name", "filename"]);
	if (block.type === "table") return firstText(rowsOf(block).flat().map(cellText));
	const text = plainText(block.content ?? []);
	if (block.type === "codeBlock") return firstText(text.split("\n"));
	return firstText([
		text,
		...Array.from(placedBlocks(block.children ?? []).values(), ({ block: child }) => plainText(child.content, "")),
	]);
}

/** 본문 블록의 줄 이름과 설명. 이름은 늘 `본문`으로 시작하고, 설명은 블록에 글이 있을 때만 있다. */
export function describeBodyBlock(placed: PlacedBlock, names: BodyBlockNames): { label: string; detail?: string } {
	const kind = kindName(placed, names);
	return { label: kind ? `${names.body} · ${kind}` : names.body, detail: writtenText(placed.block) };
}
