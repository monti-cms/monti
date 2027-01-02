import { Button, ContextMenuItem, Icon, LocaleMenu } from "@monti-cms/ui";
import { RotateCcw, Upload } from "lucide-react";
import { MixedBulkBar, MixedBulkContextMenu } from "../../../entities/folder/ui/mixed-bulk-bar.tsx";
import { StatusBarStart, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
import type { PublicationReview } from "../../../shared/api/publication-review.ts";
import { localeName } from "../../../shared/i18n/format.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";

export interface ListStatusBarProps {
	collection: string;
	/** 사이트 언어. 둘 이상일 때만 언어 메뉴가 선다. */
	locales: readonly string[];
	/** 목록이 보는 언어. */
	locale: string;
	onSelectLocale: (locale: string) => void;
}

/** 앱 공통 상태 줄에 목록의 맥락을 알리고, 다국어 사이트면 왼쪽에 언어 메뉴를 꽂는다. */
export function ListStatusBar({ collection, locales, locale, onSelectLocale }: ListStatusBarProps) {
	const m = useMessages();
	useStatusBarContext({ screen: "list", collection, locale });
	return (
		<StatusBarStart>
			{locales.length > 1 ? (
				<LocaleMenu
					scope="site"
					locales={locales.map((code) => ({ code, name: localeName(code, code) }))}
					value={locale}
					onValueChange={onSelectLocale}
					labels={m.editor.translation.menu}
				/>
			) : null}
		</StatusBarStart>
	);
}

export interface ListBulkBarProps {
	count: number;
	pending: boolean;
	/** 고른 글 가운데 발행할 수 있는 것. 폴더는 들어가지 않는다. */
	publishReviews: PublicationReview[];
	unpublishReviews: PublicationReview[];
	onClear: () => void;
	onBulkMove: () => void;
	onBulkPublish: (reviews: PublicationReview[]) => void;
	onBulkUnpublish: (reviews: PublicationReview[]) => void;
	onBulkTrash: () => void;
}

/** 하단 중앙 플로팅 일괄 작업 막대. */
export function ListBulkBar({
	count,
	pending,
	publishReviews,
	unpublishReviews,
	onClear,
	onBulkMove,
	onBulkPublish,
	onBulkUnpublish,
	onBulkTrash,
}: ListBulkBarProps) {
	const copy = usePublishCopy();
	return (
		<MixedBulkBar count={count} pending={pending} onClear={onClear} onBulkMove={onBulkMove} onBulkTrash={onBulkTrash}>
			<Button
				variant="quiet"
				size="md"
				disabled={pending || publishReviews.length === 0}
				onClick={() => onBulkPublish(publishReviews)}
			>
				{copy.publish}
			</Button>
			<Button
				variant="quiet"
				size="md"
				disabled={pending || unpublishReviews.length === 0}
				onClick={() => onBulkUnpublish(unpublishReviews)}
			>
				{copy.unpublish}
			</Button>
		</MixedBulkBar>
	);
}

/** 둘 이상 고른 상태에서 선택된 행·타일을 우클릭할 때 여는 목록 일괄 컨텍스트 메뉴. */
export function ListBulkContextMenu({
	count,
	pending,
	publishReviews,
	unpublishReviews,
	onBulkMove,
	onBulkPublish,
	onBulkUnpublish,
	onBulkTrash,
}: Omit<ListBulkBarProps, "onClear">) {
	const copy = usePublishCopy();
	return (
		<MixedBulkContextMenu count={count} pending={pending} onBulkMove={onBulkMove} onBulkTrash={onBulkTrash}>
			{publishReviews.length > 0 ? (
				<ContextMenuItem disabled={pending} onClick={() => onBulkPublish(publishReviews)}>
					<Icon icon={Upload} size="sm" />
					<span>{copy.publish}</span>
				</ContextMenuItem>
			) : null}
			{unpublishReviews.length > 0 ? (
				<ContextMenuItem disabled={pending} onClick={() => onBulkUnpublish(unpublishReviews)}>
					<Icon icon={RotateCcw} size="sm" />
					<span>{copy.unpublish}</span>
				</ContextMenuItem>
			) : null}
		</MixedBulkContextMenu>
	);
}
