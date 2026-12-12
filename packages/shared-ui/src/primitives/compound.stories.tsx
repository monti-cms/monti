import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link } from "lucide-react";
import {
	Button,
	Field,
	Icon,
	Input,
	Kbd,
	MenuItem,
	MenuSeparator,
	Popover,
	ProgressBar,
	SecretInput,
	SegmentedControl,
	SplitButton,
	StatusDot,
} from "../index.ts";

const meta: Meta = { title: "Compound" };
export default meta;

const themes = [
	{ value: "system", label: "시스템" },
	{ value: "light", label: "밝게" },
	{ value: "dark", label: "어둡게" },
];

const splitMenu = (
	<>
		<MenuItem>템플릿으로 시작하기</MenuItem>
		<MenuItem>파일에서 가져오기</MenuItem>
		<MenuSeparator />
		<MenuItem>빈 글</MenuItem>
	</>
);

function SplitButtons() {
	return (
		<div className="sb-row">
			<SplitButton menu={splitMenu} menuLabel="더 많은 만들기 방법">
				+ 새 글
			</SplitButton>
			<SplitButton menu={splitMenu} menuLabel="더 많은 만들기 방법" disabled>
				+ 새 글
			</SplitButton>
		</div>
	);
}

export const SplitButtonStory: StoryObj = { name: "SplitButton", render: SplitButtons };
export const SplitButtonHover: StoryObj = {
	name: "SplitButton · 호버",
	render: SplitButtons,
	parameters: { pseudo: { hover: true } },
};
export const SplitButtonFocus: StoryObj = {
	name: "SplitButton · 키보드 초점",
	render: SplitButtons,
	parameters: { pseudo: { focusVisible: true } },
};

function SecretInputs() {
	return (
		<div className="sb-col">
			<Field label="비밀 값">
				<SecretInput defaultValue="sk-monti-1234" />
			</Field>
			<Field label="비밀 값 (lg)">
				<SecretInput size="lg" defaultValue="sk-monti-1234" />
			</Field>
			<Field label="비밀 값 (sm)">
				<SecretInput size="sm" defaultValue="sk-monti-1234" />
			</Field>
			<Field label="비밀 값 (AI가 채움)">
				<SecretInput ai defaultValue="sk-monti-1234" />
			</Field>
			<Field label="비밀 값" error="키가 맞지 않아요">
				<SecretInput defaultValue="sk-monti-1234" />
			</Field>
			<Field label="비밀 값 (비활성)">
				<SecretInput disabled defaultValue="sk-monti-1234" />
			</Field>
		</div>
	);
}

export const SecretInputStory: StoryObj = { name: "SecretInput", render: SecretInputs };
export const SecretInputHover: StoryObj = {
	name: "SecretInput · 호버",
	render: SecretInputs,
	parameters: { pseudo: { hover: true } },
};
export const SecretInputFocus: StoryObj = {
	name: "SecretInput · 초점",
	render: SecretInputs,
	parameters: { pseudo: { focus: true, focusVisible: true } },
};

function SegmentedControls() {
	return (
		<>
			<div className="sb-row">
				<SegmentedControl aria-label="테마" options={themes} defaultValue="system" />
			</div>
			<div className="sb-row">
				<SegmentedControl
					aria-label="보기"
					options={[
						{ value: "list", label: "목록" },
						{ value: "grid", label: "격자" },
					]}
					defaultValue="grid"
				/>
			</div>
			<div className="sb-row">
				<SegmentedControl aria-label="테마 (비활성)" options={themes} defaultValue="dark" disabled />
			</div>
		</>
	);
}

export const SegmentedControlStory: StoryObj = { name: "SegmentedControl", render: SegmentedControls };
export const SegmentedControlHover: StoryObj = {
	name: "SegmentedControl · 호버",
	render: SegmentedControls,
	parameters: { pseudo: { hover: true } },
};
export const SegmentedControlFocus: StoryObj = {
	name: "SegmentedControl · 키보드 초점",
	render: SegmentedControls,
	parameters: { pseudo: { focusVisible: true } },
};

export const StatusAndKbd: StoryObj = {
	name: "StatusDot · Kbd",
	render: () => (
		<>
			<div className="sb-row">
				<StatusDot status="draft" />
				<StatusDot status="changed" />
				<StatusDot status="published" />
			</div>
			<div className="sb-row">
				<Kbd>⌘</Kbd>
				<Kbd>K</Kbd>
				<Kbd>Esc</Kbd>
			</div>
		</>
	),
};

export const ProgressBarStory: StoryObj = {
	name: "ProgressBar",
	render: () => (
		<div className="sb-col">
			<ProgressBar label="진행" value={62} />
			<ProgressBar aria-label="올리는 중" value={0} />
			<ProgressBar aria-label="올리는 중" value={100} />
		</div>
	),
};

function LinkPopover({ open }: { open?: boolean }) {
	return (
		<Popover
			defaultOpen={open}
			title="링크"
			trigger={
				<Button iconOnly aria-label="링크">
					<Icon icon={Link} />
				</Button>
			}
		>
			<Input placeholder="https://" aria-label="주소" />
		</Popover>
	);
}

export const PopoverStory: StoryObj = { name: "Popover", render: () => <LinkPopover /> };
export const PopoverOpen: StoryObj = {
	name: "Popover · 열림",
	render: () => (
		<div style={{ minHeight: 160 }}>
			<LinkPopover open />
		</div>
	),
};
