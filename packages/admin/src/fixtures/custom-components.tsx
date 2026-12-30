// 스토리가 함께 쓰는 사이트의 맞춤 블록 컴포넌트. `<MontiDoc components />`에 주는 것과 같은 모양이다. 화면 코드는 이 파일을 가져오지 않는다.

import type { BlockRenderProps, RenderComponents } from "@monti-cms/render";
import type { SiteBlocks } from "../shared/lib/site-blocks.ts";
import { siteBlocks } from "./custom-blocks.ts";

function Callout({ attrs, children }: BlockRenderProps<{ tone?: string; title?: string }>) {
	return (
		<aside data-site="callout" data-tone={attrs.tone} className="rounded-block bg-fill p-4">
			{attrs.title ? <p className="m-0 mb-2 font-semibold">{attrs.title}</p> : null}
			<div>{children}</div>
		</aside>
	);
}

function Collapsible({ attrs, children }: BlockRenderProps<{ title?: string; defaultOpen?: boolean }>) {
	return (
		<details data-site="collapsible" open={attrs.defaultOpen ?? false}>
			<summary className="py-1">{attrs.title ?? "더 보기"}</summary>
			<div>{children}</div>
		</details>
	);
}

function Banner({ attrs, children }: BlockRenderProps<{ badge?: string }>) {
	return (
		<p data-site="banner" className="m-0">
			{attrs.badge ? <strong>{attrs.badge} </strong> : null}
			{children}
		</p>
	);
}

const MathView = ({ attrs }: BlockRenderProps<{ source: string }>) => (
	<pre data-site="math" className="whitespace-pre-wrap">
		{attrs.source || "수식"}
	</pre>
);

const Metric = ({ attrs }: BlockRenderProps<{ value: number; label: string }>) => (
	<p data-site="metric" className="m-0">
		{attrs.label}: {attrs.value}
	</p>
);

const Badge = ({ attrs }: BlockRenderProps<{ title: string }>) => (
	<p data-site="badge" className="m-0 font-semibold">
		{attrs.title}
	</p>
);

const box = (name: string) =>
	function Box({ attrs, children }: BlockRenderProps<{ label?: string }>) {
		return (
			<section data-site={name} className="py-2">
				{attrs.label ? <p className="m-0 mb-2 font-semibold">{attrs.label}</p> : null}
				<div>{children}</div>
			</section>
		);
	};

/** 정의가 있는 블록마다의 사이트 컴포넌트. */
export const siteComponents = {
	callout: Callout,
	collapsible: Collapsible,
	banner: Banner,
	math: MathView,
	metric: Metric,
	badge: Badge,
	tabs: box("tabs"),
	tab: box("tab"),
	codeExplorer: box("codeExplorer"),
	strictGroup: box("strictGroup"),
	strictItem: box("strictItem"),
} as RenderComponents;

/** 맞춤 블록이 모두 갖춰진 사이트. */
export const site: SiteBlocks = { blocks: siteBlocks, components: siteComponents };
