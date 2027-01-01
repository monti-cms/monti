import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowDownToLine, Check, MoreHorizontal, RotateCcw } from "lucide-react";
import { expect, fn, waitFor } from "storybook/test";
import { Button, Icon, Menu, MenuItem, Tooltip } from "../foundation.ts";
import { Thumbnail } from "../primitives/thumbnail.tsx";
import { ExcerptList, ExcerptRow } from "./excerpt-row.tsx";
import { FloatingPanel } from "./floating-panel.tsx";

const onOpen = fn();

const open = (event: { preventDefault: () => void }) => {
	event.preventDefault();
	onOpen();
};

function More() {
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="xs" iconOnly aria-label="더 보기">
					<Icon icon={MoreHorizontal} size="sm" />
				</Button>
			}
		>
			<MenuItem>복사</MenuItem>
			<MenuItem>연결 해제</MenuItem>
		</Menu>
	);
}

const ACTIONS = (
	<>
		<Tooltip label="본문에 넣기">
			<Button variant="quiet" size="xs" iconOnly aria-label="본문에 넣기">
				<Icon icon={ArrowDownToLine} size="sm" />
			</Button>
		</Tooltip>
		<Tooltip label="사용함으로 표시">
			<Button variant="quiet" size="xs" iconOnly aria-label="사용함으로 표시">
				<Icon icon={Check} size="sm" />
			</Button>
		</Tooltip>
		<More />
	</>
);

const UNDO = (
	<>
		<Tooltip label="되돌리기">
			<Button variant="quiet" size="xs" iconOnly aria-label="되돌리기">
				<Icon icon={RotateCcw} size="sm" />
			</Button>
		</Tooltip>
		<More />
	</>
);

const LONG = "띄어쓰기없이이어지는아주긴이름".repeat(8);

const meta = {
	title: "Components/Layout/ExcerptList",
	component: ExcerptList,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => (
			<div className="flex h-140 flex-col items-end bg-frame p-3">
				<FloatingPanel surface="floating" body="paper" scroll="none" title="자료 5" onClose={fn()}>
					<div className="flex flex-col gap-2 p-2">
						<Story />
					</div>
				</FloatingPanel>
			</div>
		),
	],
	args: { label: "자료", children: null },
	beforeEach: () => {
		onOpen.mockClear();
	},
} satisfies Meta<typeof ExcerptList>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본 · 줄을 누르면 열고, 가리키면 줄 높이는 그대로 단추가 뜬다",
	args: {
		children: (
			<>
				<ExcerptRow
					title="이벤트 버스 글에 인용하기"
					excerpt="이벤트 이름과 페이로드를 한 타입에서 끌어내는 방법. 세 번째 예제가 지금 코드와 같다."
					source="typesafe.ai"
					href="#a"
					onClick={open}
					actions={ACTIONS}
				/>
				<ExcerptRow
					untitled
					title="초안은 완성된 생각이 아니라 생각을 시작하는 자리다. 그래서 빈 화면보다 조각 하나가 낫다."
					href="#b"
					onClick={open}
					actions={ACTIONS}
				/>
				<ExcerptRow
					title="표지 후보"
					excerpt="벽돌색과 먹색의 대비."
					media={<Thumbnail size="preview">그림</Thumbnail>}
					href="#c"
					onClick={open}
					actions={ACTIONS}
				/>
			</>
		),
	},
	play: async ({ canvas, userEvent }) => {
		const row = canvas.getByRole("link", { name: "이벤트 버스 글에 인용하기" }).closest("li") as HTMLElement;
		const height = row.offsetHeight;
		const action = canvas.getAllByRole("button", { name: "본문에 넣기" })[0];
		await userEvent.tab();
		await userEvent.tab();
		await expect(canvas.getByRole("link", { name: "이벤트 버스 글에 인용하기" })).toHaveFocus();
		await waitFor(() => expect(getComputedStyle(action.parentElement as HTMLElement).opacity).toBe("1"));
		await expect(row.offsetHeight).toBe(height);
		await userEvent.click(canvas.getByRole("link", { name: "표지 후보" }));
		await expect(onOpen).toHaveBeenCalledOnce();
	},
};

export const Done: Story = {
	name: "다 쓴 글감 · 체크와 취소선으로 한 줄만 남는다",
	args: {
		children: (
			<>
				<ExcerptRow done title="로컬 퍼스트 소프트웨어" source="inkandswitch.com" href="#a" actions={UNDO} />
				<ExcerptRow done untitled title="좋은 도구는 쓰는 동안 잊힌다." href="#b" actions={UNDO} />
			</>
		),
	},
};

export const WorstCase: Story = {
	name: "긴 글 · 제목은 한 줄, 발췌는 두 줄에서 줄고 늘 선 단추를 밀어내지 않는다",
	args: {
		children: (
			<>
				<ExcerptRow
					title={LONG}
					excerpt={LONG}
					source={`${"sub.".repeat(20)}example.com`}
					href="#a"
					actions={ACTIONS}
				/>
				<ExcerptRow untitled title={LONG} href="#b" trailing={<Button size="xs">연결</Button>} />
				<ExcerptRow done title={LONG} source={`${"sub.".repeat(20)}example.com`} href="#c" actions={UNDO} />
			</>
		),
	},
};
