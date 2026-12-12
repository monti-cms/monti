import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { LanguageTabs, SuggestionCard, SuggestionMark, type ThreadEntry, WritingColumn } from "../index.ts";

const meta: Meta = { title: "Editor", parameters: { layout: "fullscreen" } };
export default meta;

const tabs = [
	{ code: "ko", label: "한국어" },
	{ code: "en", label: "English", note: "번역 전" },
	{ code: "ja", label: "日本語", note: "번역 전" },
];

const short: ThreadEntry[] = [
	{
		id: "1",
		who: "monti",
		time: "방금",
		change: {
			before: "이번에는 정말로 마지막이라고 몇 번이나 다짐했지만, 사실 그 다짐도 세 번째다.",
			after: "이번이 마지막이라는 다짐도 세 번째다.",
		},
		text: "'몇 번이나'와 '세 번째'가 같은 말을 되풀이해요. 횟수는 앞 문장에 이미 있어서 줄였어요.",
	},
];

const long: ThreadEntry[] = [
	...short,
	{ id: "2", who: "me", time: "1분 전", text: "더 부드럽게, 말투는 그대로 두고" },
	{
		id: "3",
		who: "monti",
		time: "1분 전",
		change: { before: "이번이 마지막이라는 다짐도 세 번째다.", after: "이번이 마지막이라는 다짐도, 사실 세 번째다." },
		text: "딱딱한 느낌만 덜었어요. 말투는 '~다'체 그대로예요.",
	},
	{ id: "4", who: "me", time: "방금", text: "'사실'은 빼 줘" },
	{ id: "5", who: "monti", time: "방금", text: "뺐어요. 문장이 한 번 더 가벼워졌어요." },
];

export const Page: StoryObj = {
	render: () => {
		const [open, setOpen] = useState(1);
		return (
			<div style={{ padding: "16px 24px 120px", position: "relative" }}>
				<LanguageTabs tabs={tabs} value="ko" />
				<WritingColumn title="블로그를 다시 만든 이유">
					<p>
						세 번째로 블로그를 갈아엎었다.{" "}
						<SuggestionMark
							n={1}
							open={open === 1}
							original="이번에는 정말로 마지막이라고 몇 번이나 다짐했지만, 사실 그 다짐도 세 번째다."
							onClick={() => setOpen(open === 1 ? 0 : 1)}
						>
							이번이 마지막이라는 다짐도 세 번째다.
						</SuggestionMark>{" "}
						그래도 이번엔 이유가 조금 다르다. 글을 쓰는 시간보다 도구를 고치는 시간이 더 길어졌기 때문이다.
					</p>
					<p>
						두 번째는 노션을 그대로 블로그로 쓰는 방식이었다. 쓰기는 편했지만{" "}
						<SuggestionMark n={2} original="주소가 길고 읽기 어려웠고" onClick={() => setOpen(2)}>
							주소를 마음대로 정할 수 없었고
						</SuggestionMark>
						, 다른 언어로 옮긴 글을 한 글에 묶어 둘 방법이 없었다.
					</p>
					<p>
						그래서 이번에는 쓰기와 옮기기, 발행을 한곳에서 하는 작은 CMS를 직접 만들었다.{" "}
						<SuggestionMark n={3} onClick={() => setOpen(3)}>
							AI는 글을 대신 쓰지 않고, 고칠 곳을 제안만 한다.
						</SuggestionMark>{" "}
						받을지 말지는 언제나 내가 정한다.
					</p>
				</WritingColumn>
				{open === 1 ? (
					<div style={{ position: "absolute", left: "calc(50% - 340px)", top: 250 }}>
						<SuggestionCard index={1} total={3} title="더 짧게" thread={short} />
					</div>
				) : null}
			</div>
		);
	},
};

export const CardLongThread: StoryObj = {
	name: "Card, long thread (opens at the newest reply)",
	render: () => (
		<div style={{ padding: 24 }}>
			<SuggestionCard index={1} total={3} title="더 짧게" thread={long} />
		</div>
	),
};

export const CardThinking: StoryObj = {
	name: "Card, thinking",
	render: () => (
		<div style={{ padding: 24 }}>
			<SuggestionCard index={2} total={3} title="고쳐 쓰기" thread={short} busy />
		</div>
	),
};
