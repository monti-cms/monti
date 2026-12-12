// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	AiChatPanel,
	ChatInput,
	ChatItem,
	ChatMessage,
	CodeBlock,
	CodeBlockContent,
	CodeBlockLine,
	InlineDiff,
	MontiLauncher,
	MontiPet,
	ToolApprovalCard,
} from "./index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let roots: Root[] = [];

function mount(ui: ReactNode): HTMLElement {
	const host = document.createElement("div");
	document.body.append(host);
	const root = createRoot(host);
	roots.push(root);
	act(() => root.render(ui));
	return host;
}

afterEach(() => {
	for (const root of roots) act(() => root.unmount());
	roots = [];
	document.body.innerHTML = "";
});

/** 이름(글자 또는 aria-label)으로 버튼을 찾는다. */
function button(host: HTMLElement, name: string): HTMLButtonElement | undefined {
	return [...host.querySelectorAll("button")].find(
		(el) => el.getAttribute("aria-label") === name || el.textContent?.trim() === name,
	);
}

function click(el: Element | undefined) {
	if (!el) throw new Error("누를 것이 없다");
	act(() => (el as HTMLElement).click());
}

function type(textarea: HTMLTextAreaElement, value: string) {
	const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
	act(() => {
		setter?.call(textarea, value);
		textarea.dispatchEvent(new Event("input", { bubbles: true }));
	});
}

function press(target: Element, init: KeyboardEventInit): KeyboardEvent {
	const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
	act(() => {
		target.dispatchEvent(event);
	});
	return event;
}

const FIRST = { id: "a", title: "«API 키 넣기» 요약 바꾸기" };
const ITEMS = [FIRST, { id: "b", title: "«표 넣기» 태그 더하기" }, { id: "c", title: "«각주 달기» 발행" }];

describe("ToolApprovalCard", () => {
	it("1건은 승인 · 거절 버튼으로 그 1건의 id를 돌려준다", () => {
		const onApprove = vi.fn();
		const onReject = vi.fn();
		const host = mount(<ToolApprovalCard items={[FIRST]} onApprove={onApprove} onReject={onReject} />);
		click(button(host, "승인"));
		click(button(host, "거절"));
		expect(onApprove).toHaveBeenCalledWith(["a"]);
		expect(onReject).toHaveBeenCalledWith(["a"]);
	});

	it("여러 건은 모두 고른 채로 시작하고, 선택 승인은 고른 건의 id만 돌려준다", () => {
		const onApprove = vi.fn();
		const onReject = vi.fn();
		const host = mount(<ToolApprovalCard items={ITEMS} onApprove={onApprove} onReject={onReject} />);
		expect(host.textContent).toContain("도구 실행 3건 승인 대기");
		expect(button(host, "선택 승인 (3)")).toBeDefined();
		click(host.querySelector('[aria-label="«표 넣기» 태그 더하기 고르기"]') ?? undefined);
		click(button(host, "선택 승인 (2)"));
		expect(onApprove).toHaveBeenCalledWith(["a", "c"]);
		expect(onReject).not.toHaveBeenCalled();
	});

	it("카드가 열린 뒤에 들어온 요청도 고른 채로 선다", () => {
		const host = document.createElement("div");
		document.body.append(host);
		const root = createRoot(host);
		roots.push(root);
		act(() => root.render(<ToolApprovalCard items={ITEMS.slice(0, 2)} />));
		act(() => root.render(<ToolApprovalCard items={ITEMS} />));
		expect(button(host, "선택 승인 (3)")).toBeDefined();
	});

	it("모두 거절은 모든 건의 id를 거절로 돌려준다", () => {
		const onReject = vi.fn();
		const host = mount(<ToolApprovalCard items={ITEMS} onReject={onReject} />);
		click(button(host, "모두 거절"));
		expect(onReject).toHaveBeenCalledWith(["a", "b", "c"]);
	});

	it("답한 뒤에는 버튼 대신 답이 선다", () => {
		const host = mount(<ToolApprovalCard items={[FIRST]} status="approved" />);
		expect(button(host, "승인")).toBeUndefined();
		expect(host.textContent).toContain("승인함");
	});
});

describe("ChatInput", () => {
	const setup = (props: Partial<Parameters<typeof ChatInput>[0]> = {}) => {
		const onSubmit = vi.fn();
		const host = mount(<ChatInput onSubmit={onSubmit} {...props} />);
		const textarea = host.querySelector("textarea") as HTMLTextAreaElement;
		return { host, textarea, onSubmit };
	};

	it("Enter로 보내고 칸을 비운다", () => {
		const { textarea, onSubmit } = setup();
		type(textarea, "요약을 줄여 줘");
		press(textarea, { key: "Enter" });
		expect(onSubmit).toHaveBeenCalledWith("요약을 줄여 줘");
		expect(textarea.value).toBe("");
	});

	it("Shift+Enter는 보내지 않고 줄을 바꾸게 둔다", () => {
		const { textarea, onSubmit } = setup();
		type(textarea, "첫 줄");
		const event = press(textarea, { key: "Enter", shiftKey: true });
		expect(onSubmit).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
	});

	it("한글 조합 중의 Enter는 보내지 않는다", () => {
		const { textarea, onSubmit } = setup();
		type(textarea, "안녕");
		press(textarea, { key: "Enter", isComposing: true });
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("빈 글은 보내지 않는다", () => {
		const { textarea, onSubmit } = setup();
		type(textarea, "   ");
		press(textarea, { key: "Enter" });
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("답이 흘러드는 중에는 멈추기 버튼이 서고, Enter로 보내지 않는다", () => {
		const onStop = vi.fn();
		const { host, textarea, onSubmit } = setup({ streaming: true, onStop });
		expect(button(host, "보내기")).toBeUndefined();
		click(button(host, "멈추기"));
		expect(onStop).toHaveBeenCalledOnce();
		type(textarea, "하나 더");
		press(textarea, { key: "Enter" });
		expect(onSubmit).not.toHaveBeenCalled();
	});
});

describe("InlineDiff", () => {
	it("적용 · 거절 버튼이 각자의 콜백을 부른다", () => {
		const onApply = vi.fn();
		const onReject = vi.fn();
		const host = mount(<InlineDiff label="요약" before="옛" after="새" onApply={onApply} onReject={onReject} />);
		click(button(host, "적용"));
		click(button(host, "거절"));
		expect(onApply).toHaveBeenCalledOnce();
		expect(onReject).toHaveBeenCalledOnce();
	});

	it("바뀐 줄만 뺀 줄 · 더한 줄로 보이고 같은 줄은 그대로 둔다", () => {
		const host = mount(<InlineDiff label="본문" before={"같은 줄\n옛 줄"} after={"같은 줄\n새 줄"} />);
		expect(host.querySelector("del")?.textContent).toBe("옛 줄");
		expect(host.querySelector("ins")?.textContent).toBe("새 줄");
		expect(host.querySelector('[data-kind="same"]')?.textContent).toBe("같은 줄");
	});

	it("충돌 메시지가 있을 때만 경고 띠가 선다", () => {
		const host = mount(<InlineDiff label="요약" before="a" after="b" conflictMessage="그사이 이 칸을 직접 고쳤어요" />);
		expect(host.querySelector('[role="alert"]')?.textContent).toContain("그사이 이 칸을 직접 고쳤어요");
		const plain = mount(<InlineDiff label="요약" before="a" after="b" />);
		expect(plain.querySelector('[role="alert"]')).toBeNull();
	});
});

describe("CodeBlock", () => {
	it("글자 하나만 주면 고정폭 칸과 복사 버튼이 선다", () => {
		const host = mount(<CodeBlock>{"const x = 1;"}</CodeBlock>);
		expect(host.querySelector("pre")?.textContent).toBe("const x = 1;");
		expect(button(host, "복사")).toBeDefined();
	});

	it("차이 줄은 종류를 data-variant로 남긴다", () => {
		const host = mount(
			<CodeBlock>
				<CodeBlockContent>
					<CodeBlockLine variant="removed">old</CodeBlockLine>
					<CodeBlockLine variant="added">new</CodeBlockLine>
				</CodeBlockContent>
			</CodeBlock>,
		);
		const kinds = [...host.querySelectorAll('[data-slot="code-block-line"]')].map((el) =>
			el.getAttribute("data-variant"),
		);
		expect(kinds).toEqual(["removed", "added"]);
	});
});

describe("MontiLauncher", () => {
	it("누르면 onClick을 부르고, 열린 패널은 눌린 상태로 알린다", () => {
		const onClick = vi.fn();
		const host = mount(<MontiLauncher label="Monti" active onClick={onClick} />);
		const el = host.querySelector("button");
		click(el ?? undefined);
		expect(onClick).toHaveBeenCalledOnce();
		expect(el?.getAttribute("aria-pressed")).toBe("true");
	});

	it("기다리는 승인이 있을 때만 숫자 점이 선다", () => {
		const host = mount(<MontiLauncher badgeCount={3} />);
		expect(host.querySelector('[data-slot="monti-launcher-badge"]')?.textContent).toBe("3");
		expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("Monti AI 열기, 3건 승인 대기");
		const none = mount(<MontiLauncher badgeCount={0} />);
		expect(none.querySelector('[data-slot="monti-launcher-badge"]')).toBeNull();
	});

	it("기본은 글자 · 단축키 없이 눈만 선 알약이고, 글자나 단축키를 주면 눈 옆에 그것이 선다", () => {
		const pill = mount(<MontiLauncher size="lg" />);
		const el = pill.querySelector("button");
		expect(el?.getAttribute("data-shape")).toBe("pill");
		expect(el?.getAttribute("aria-label")).toBe("Monti AI 열기");
		expect(el?.textContent).toBe("");
		const keysOnly = mount(<MontiLauncher shortcut={["⌘", "J"]} />);
		expect(keysOnly.querySelector("button")?.getAttribute("data-shape")).toBe("labelled");
		expect(keysOnly.querySelector("button")?.getAttribute("aria-label")).toBe("Monti AI 열기");
		expect(keysOnly.querySelector('[data-slot="monti-launcher-shortcut"]')?.textContent).toBe("⌘J");
		const labelled = mount(<MontiLauncher label="Monti" shortcut={["⌘", "J"]} />);
		expect(labelled.querySelector("button")?.getAttribute("data-shape")).toBe("labelled");
		expect(labelled.querySelector("button")?.textContent).toContain("Monti");
	});

	it("말풍선이 감쌀 수 있게 받은 속성을 버튼에 넘긴다", () => {
		const host = mount(<MontiLauncher data-tooltip="yes" aria-describedby="tip" />);
		const el = host.querySelector("button");
		expect(el?.getAttribute("data-tooltip")).toBe("yes");
		expect(el?.getAttribute("aria-describedby")).toBe("tip");
	});
});

describe("MontiPet", () => {
	it("감싸는 면 없이 몸 전체의 Monti만 선 버튼이고, 누르면 onClick을 부른다", () => {
		const onClick = vi.fn();
		const host = mount(<MontiPet onClick={onClick} />);
		const el = host.querySelector('[data-slot="monti-pet"]');
		expect(el?.getAttribute("aria-label")).toBe("Monti AI 열기");
		expect(el?.querySelector('[data-variant="logo"]')).not.toBeNull();
		click(el ?? undefined);
		expect(onClick).toHaveBeenCalledOnce();
	});

	it("기다리는 승인이 있을 때만 숫자 점이 서고, 이름에 그 수가 붙는다", () => {
		const host = mount(<MontiPet badgeCount={2} />);
		expect(host.querySelector('[data-slot="monti-pet-badge"]')?.textContent).toBe("2");
		expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("Monti AI 열기, 2건 승인 대기");
		const none = mount(<MontiPet badgeCount={0} />);
		expect(none.querySelector('[data-slot="monti-pet-badge"]')).toBeNull();
	});
});

describe("AiChatPanel", () => {
	it("머리 줄에는 아이콘 없이 대화 이름만 서고, 기본 이름은 새 대화다", () => {
		const plain = mount(<AiChatPanel empty />);
		const heading = plain.querySelector('[data-slot="floating-panel-header"] h2');
		expect(heading?.textContent).toBe("새 대화");
		expect(heading?.querySelector("svg, img, [data-slot]")).toBeNull();
		const named = mount(<AiChatPanel title="태그 정리하기" empty />);
		expect(named.querySelector('[data-slot="floating-panel-header"] h2')?.textContent).toBe("태그 정리하기");
	});

	it("빈 대화에서는 대화 칸 대신 첫 질문 제안이 서고, 누르면 onSelect를 부른다", () => {
		const onSelect = vi.fn();
		const host = mount(<AiChatPanel empty suggestions={[{ label: "요약 줄이기", onSelect }]} />);
		expect(host.textContent).toContain("무엇을 도와드릴까요?");
		expect(host.querySelector('[data-slot="message-scroller"]')).toBeNull();
		click(button(host, "요약 줄이기"));
		expect(onSelect).toHaveBeenCalledOnce();
	});

	it("대화 중에는 글들과 생각하는 알약이 대화 칸 안에 선다", () => {
		const host = mount(
			<AiChatPanel thinking>
				<ChatItem messageId="m1" scrollAnchor>
					<ChatMessage from="user">요약을 줄여 줘</ChatMessage>
				</ChatItem>
			</AiChatPanel>,
		);
		const thread = host.querySelector('[data-slot="message-scroller"]');
		expect(thread?.textContent).toContain("요약을 줄여 줘");
		expect(thread?.querySelector('[data-slot="thinking-indicator"]')).not.toBeNull();
		expect(host.querySelector('[data-slot="ai-chat-suggestions"]')).toBeNull();
	});
});
