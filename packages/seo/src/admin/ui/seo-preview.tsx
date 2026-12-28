import type { AdminPluginApi } from "@monti-cms/admin";
import type { MediaItem } from "@monti-cms/core";
import { Badge, Icon, SectionStack, StackSection, Thumbnail } from "@monti-cms/ui";
import { useQuery } from "@tanstack/react-query";
import { Image } from "lucide-react";
import { fieldValuesOf } from "../../constants.ts";
import type { SeoFollows } from "../../types.ts";
import { shareImageOf } from "../model/preview.ts";
import { MESSAGES } from "./messages.ts";

interface MediaReads {
	get(input: { id: string }): Promise<MediaItem>;
}

/**
 * 공유 이미지의 주소. 이미지마다 쿼리가 따로라 id가 바뀌거나 팝업이 닫히면 앞선 요청은 중단되고 늦은 답은 버려진다. 읽지 못하면
 * 이미지가 없는 것으로 본다.
 */
function useShareImage(api: AdminPluginApi, id: string | undefined): string | undefined {
	const { data, isError } = useQuery({
		queryKey: ["media", "get", id],
		queryFn: ({ signal }) => api.resource<MediaReads>("media").get({ id: id ?? "" }, { signal }),
		enabled: id !== undefined,
	});
	return isError ? undefined : shareImageOf(data);
}

/** 제목과 설명. 비어 있으면 흐린 안내를 대신 적는다. */
function Snippet({
	title,
	description,
	language,
}: {
	title?: string;
	description?: string;
	language: AdminPluginApi["language"];
}) {
	const m = MESSAGES[language];
	return (
		<div className="flex flex-col gap-1">
			<p
				className={`wrap-anywhere m-0 line-clamp-2 font-semibold text-type-control ${title ? "text-ink" : "text-ink-soft"}`}
			>
				{title ?? m.noTitle}
			</p>
			<p className="wrap-anywhere m-0 line-clamp-2 text-ink-soft text-type-label">{description ?? m.noDescription}</p>
		</div>
	);
}

/** 지금 초안이 검색 결과와 공유 카드에서 보이는 모습. 비어 있는 SEO 값은 사이트처럼 폴백 필드의 값으로 채운다. */
export function SeoPreview({
	fields,
	follows,
	api,
}: {
	fields: Record<string, unknown>;
	follows: SeoFollows;
	api: AdminPluginApi;
}) {
	const { title, description, imageId, noindex } = fieldValuesOf(fields, follows);
	const image = useShareImage(api, imageId);
	const m = MESSAGES[api.language];
	const snippet = <Snippet title={title} description={description} language={api.language} />;
	return (
		<SectionStack>
			<StackSection title={m.search}>
				{snippet}
				{noindex ? (
					<div className="flex">
						<Badge tone="warning">{m.noindex}</Badge>
					</div>
				) : null}
			</StackSection>
			<StackSection title={m.share}>
				<div className="aspect-40/21 w-full">
					<Thumbnail size="preview">
						{image ? (
							<img src={image} alt="" className="h-full w-full object-cover" />
						) : (
							<Icon icon={Image} size="lg" />
						)}
					</Thumbnail>
				</div>
				{snippet}
			</StackSection>
		</SectionStack>
	);
}
