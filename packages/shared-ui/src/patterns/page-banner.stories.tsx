import type { Meta, StoryObj } from "@storybook/react-vite";
import { Banner } from "../primitives/banner.tsx";
import { TextButton } from "../primitives/text-button.tsx";
import { LONG_SLUG, LONG_TITLE } from "../stories/extremes.ts";
import { forced, Width } from "../stories/kit.tsx";
import { BannerArea, PageBanner } from "./page-banner.tsx";
import { PageHeader } from "./page-header.tsx";

const meta = {
	title: "Page/PageBanner",
	decorators: [
		(Story) => (
			<Width>
				<Story />
			</Width>
		),
	],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const retry = (
	<TextButton size="caption" variant="underline">
		다시 시도
	</TextButton>
);

/** 틀의 띠(넓은 일)가 위, 페이지가 보낸 띠가 그 아래. 페이지는 띠 아래로 내려간다. */
function Page({ pageBanner = true, siteBanner = true }: { pageBanner?: boolean; siteBanner?: boolean }) {
	return (
		<BannerArea
			banner={
				siteBanner ? (
					<Banner title="로그인이 풀렸습니다" tone="danger">
						{retry}
					</Banner>
				) : undefined
			}
		>
			<div style={{ padding: "24px 0" }}>
				<PageHeader title="API 키" />
				{pageBanner && (
					<PageBanner>
						<Banner title="읽을 수 없는 키가 있습니다" meta="검색 노출">
							{retry}
						</Banner>
					</PageBanner>
				)}
			</div>
		</BannerArea>
	);
}

export const Default: Story = { render: () => <Page /> };
export const PageOnly: Story = { render: () => <Page siteBanner={false} /> };
/** 띠가 없으면 자리도 없다. */
export const Empty: Story = { render: () => <Page siteBanner={false} pageBanner={false} /> };
export const Hover: Story = { parameters: forced("hover"), render: () => <Page /> };
export const FocusVisible: Story = { parameters: forced("focusVisible"), render: () => <Page /> };
export const LongContent: Story = {
	render: () => (
		<BannerArea
			banner={
				<Banner title={LONG_TITLE} meta={LONG_SLUG}>
					{retry}
				</Banner>
			}
		>
			<PageHeader title="글" />
		</BannerArea>
	),
};
export const ManyItems: Story = {
	render: () => (
		<BannerArea
			banner={
				<>
					<Banner title="로그인이 풀렸습니다" tone="danger" />
					<Banner title="스키마 변경이 적용되지 않았습니다" meta="monti.schema.ts" />
				</>
			}
		>
			<PageBanner>
				<Banner title="전송 3건이 실패했습니다" tone="danger" plainMeta meta="모두 다시 보내기">
					{retry}
				</Banner>
				<Banner title="휴지통에 있는 글입니다" tone="neutral" />
			</PageBanner>
			<PageHeader title="활동 기록" />
		</BannerArea>
	),
};
export const Dark: Story = { globals: { theme: "dark" }, render: () => <Page /> };
