import {
	Code2,
	Heading1,
	Heading2,
	Heading3,
	List,
	ListOrdered,
	ListTodo,
	type LucideIcon,
	Pilcrow,
	Quote,
} from "lucide-react";
import type { TurnKind } from "./block-transforms.ts";

/** 서로 전환할 수 있는 블록 종류의 아이콘과 마크다운 글자. `전환` 메뉴에 이 순서로 서고, 슬래시 메뉴도 같은 것을 쓴다. */
export const TURN_KINDS: readonly { kind: TurnKind; icon: LucideIcon; hint?: string }[] = [
	{ kind: "paragraph", icon: Pilcrow },
	{ kind: "h1", icon: Heading1, hint: "#" },
	{ kind: "h2", icon: Heading2, hint: "##" },
	{ kind: "h3", icon: Heading3, hint: "###" },
	{ kind: "bulletList", icon: List, hint: "-" },
	{ kind: "orderedList", icon: ListOrdered, hint: "1." },
	{ kind: "checklist", icon: ListTodo, hint: "[]" },
	{ kind: "quote", icon: Quote, hint: ">" },
	{ kind: "codeBlock", icon: Code2, hint: "```" },
];
