import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AiSuggestion, ChatInput, ChipField, MontiLauncher, Panel, PrefixInput, ThinkingStatus } from "../index.ts";

const noop = () => {};

describe("ChatInput", () => {
	it("붙임 칩이 글 칸과 같은 상자 안에 흐른다", () => {
		const html = renderToStaticMarkup(
			<ChatInput
				value=""
				onValueChange={noop}
				attachments={[{ id: "1", kind: "post", name: "블로그를 다시 만든 이유" }]}
			/>,
		);
		expect(html.indexOf("블로그를 다시 만든 이유")).toBeLessThan(html.indexOf("<textarea"));
		expect(html.match(/monti-chat-input/g)?.length).toBe(1);
	});

	it("비어 있으면 보내기가 잠기고, 일하는 중이면 멈추기가 된다", () => {
		expect(renderToStaticMarkup(<ChatInput value="" onValueChange={noop} />)).toMatch(
			/aria-label="보내기"[^>]*disabled/,
		);
		expect(renderToStaticMarkup(<ChatInput value="a" onValueChange={noop} busy />)).toContain('aria-label="멈추기"');
	});

	it("모델 고르기는 없다", () => {
		expect(renderToStaticMarkup(<ChatInput value="" onValueChange={noop} />)).not.toContain("모델");
	});

	it("안내 문구는 monti에게 부탁하기다", () => {
		expect(renderToStaticMarkup(<ChatInput value="" onValueChange={noop} />)).toContain(
			'placeholder="monti에게 부탁하기"',
		);
	});
});

describe("Launcher, Panel, fields", () => {
	it("런처는 개수를 배지로 보이고 이름에도 넣는다", () => {
		const html = renderToStaticMarkup(<MontiLauncher count={3} />);
		expect(html).toContain("monti-launcher-badge");
		expect(html).toContain("제안 3개");
	});

	it("개수가 없으면 배지가 없다", () => {
		expect(renderToStaticMarkup(<MontiLauncher />)).not.toContain("badge");
	});

	it("패널은 닫기 버튼과 제목을 둔다", () => {
		const html = renderToStaticMarkup(
			<Panel title="글 설정" onClose={noop}>
				a
			</Panel>,
		);
		expect(html).toContain("글 설정");
		expect(html).toContain('aria-label="닫기"');
	});

	it("AI 칩에는 말랑별이 붙는다", () => {
		const html = renderToStaticMarkup(
			<ChipField
				chips={[
					{ id: "1", label: "CMS", ai: true },
					{ id: "2", label: "회고" },
				]}
			/>,
		);
		expect(html.match(/monti-ai-mark/g)?.length).toBe(1);
	});

	it("주소 입력은 앞 글자를 고정으로 보인다", () => {
		expect(renderToStaticMarkup(<PrefixInput prefix="/posts/" defaultValue="a" />)).toContain("/posts/");
	});

	it("생각하는 중과 제안 상자", () => {
		expect(renderToStaticMarkup(<ThinkingStatus />)).toContain("생각하는 중");
		expect(renderToStaticMarkup(<AiSuggestion>글</AiSuggestion>)).toContain("버리기");
	});
});
