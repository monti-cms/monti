import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, within } from "storybook/test";
import { EDITABLE, hitSize, Paper, PROSE } from "../stories/editor-demo.tsx";
import { FootnoteItem, FootnoteList } from "./footnote-list.tsx";

const meta = {
	title: "Editor/FootnoteList",
	parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const FOOTNOTES = [
	{ id: "bakery", text: "일요일에는 아홉 시에 연다." },
	{
		id: "embankment",
		text: "둑길은 1968년에 쌓았고, 2011년에 북쪽 끝 2km를 새로 포장했다. 비가 많이 온 다음 날에는 강 쪽 길이 잠기는 곳이 있어 시장 쪽으로 돌아가야 한다.",
	},
	{ id: "stop", text: "버스는 한 시간에 두 대 온다." },
];

function FootnoteDemo({ readOnly }: { readOnly?: boolean }) {
	const [notes, setNotes] = useState(FOOTNOTES);
	return (
		<Paper label={readOnly ? "읽기 전용" : "편집"}>
			<p className={`${PROSE} pb-8`}>
				아침 일곱 시, 역 앞 빵집
				{notes.map((note, index) => (
					<sup
						key={note.id}
						data-footnote-ref={readOnly ? undefined : note.id}
						tabIndex={-1}
						className="px-0.5 text-ink-soft text-type-caption"
					>
						{index + 1}
					</sup>
				))}
				에 불이 켜진다.
			</p>
			{notes.length > 0 ? (
				<FootnoteList label={readOnly ? "읽기 전용 각주" : "각주"}>
					{notes.map((note, index) => (
						<FootnoteItem
							key={note.id}
							blockId={note.id}
							number={index + 1}
							readOnly={readOnly}
							onNumberClick={
								readOnly
									? undefined
									: () => document.querySelector<HTMLElement>(`[data-footnote-ref="${note.id}"]`)?.focus()
							}
							onRemove={() => setNotes((was) => was.filter(({ id }) => id !== note.id))}
						>
							<div {...(readOnly ? null : { ...EDITABLE, "aria-label": `각주 ${index + 1}` })} className="outline-none">
								{note.text}
							</div>
						</FootnoteItem>
					))}
				</FootnoteList>
			) : null}
		</Paper>
	);
}

export const Footnotes: Story = {
	name: "각주",
	render: () => (
		<div className="flex flex-col gap-4">
			<FootnoteDemo />
			<FootnoteDemo readOnly />
		</div>
	),
	play: async ({ canvas, userEvent }) => {
		const notes = within(canvas.getByRole("region", { name: "각주" }));
		// 각주마다 블록 id가 달려 번역 칸이 원문 블록과 잇는다.
		await expect(notes.getAllByRole("listitem")[0]).toHaveAttribute("data-block-id", "bakery");
		const remove = notes.getByRole("button", { name: "각주 2 지우기" });
		await expect(hitSize(remove)).toBeGreaterThanOrEqual(24);

		// 글이 여러 줄이어도 지우기 버튼은 첫 줄의 가운데에 선다.
		const text = notes.getByRole("textbox", { name: "각주 2" }).getBoundingClientRect();
		await expect(text.height).toBeGreaterThan(20);
		const button = remove.getBoundingClientRect();
		await expect(Math.abs(button.top + button.height / 2 - (text.top + 10))).toBeLessThanOrEqual(1);

		// 각주는 본문보다 작고 흐리고, 지우기 버튼은 가리키기 전에는 글과 같은 색이다.
		const note = getComputedStyle(notes.getAllByRole("listitem")[1] as HTMLElement);
		await expect(note.fontSize).toBe("13px");
		await expect(note.color).not.toBe(getComputedStyle(canvas.getByRole("region", { name: "각주" })).color);
		await expect(getComputedStyle(remove).color).toBe(note.color);

		// 번호도 첫 줄의 가운데에 서고, 누르면 본문의 표시로 간다.
		const number = notes.getByRole("button", { name: "각주 2의 본문 자리로" });
		await expect(hitSize(number)).toBeGreaterThanOrEqual(24);
		const place = number.getBoundingClientRect();
		await expect(Math.abs(place.top + place.height / 2 - (text.top + 10))).toBeLessThanOrEqual(1);
		await userEvent.click(number);
		await expect(document.activeElement).toHaveAttribute("data-footnote-ref", "embankment");

		await userEvent.click(remove);
		await expect(notes.getAllByRole("listitem")).toHaveLength(2);
		await expect(notes.getByRole("textbox", { name: "각주 2" })).toHaveTextContent("버스는 한 시간에 두 대 온다.");

		const readOnly = within(canvas.getByRole("region", { name: "읽기 전용 각주" }));
		await expect(readOnly.getAllByRole("listitem")).toHaveLength(3);
		await expect(readOnly.queryByRole("button")).toBeNull();
	},
};
