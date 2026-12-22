import { Button, LocaleMenu } from "@monti-cms/ui";
import { MixedBulkBar } from "../../../entities/folder/ui/mixed-bulk-bar.tsx";
import { StatusBarStart, useStatusBarContext } from "../../../entities/plugin/ui/status-bar-scope.tsx";
import { usePublishCopy } from "../../../entities/schema/ui/publish-copy.tsx";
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
	publishIds: string[];
	unpublishIds: string[];
	onClear: () => void;
	onBulkMove: () => void;
	onBulkPublish: (ids: string[]) => void;
	onBulkUnpublish: (ids: string[]) => void;
	onBulkTrash: () => void;
}

/** 하단 중앙 플로팅 일괄 작업 막대. */
export function ListBulkBar({
	count,
	pending,
	publishIds,
	unpublishIds,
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
				disabled={pending || publishIds.length === 0}
				onClick={() => onBulkPublish(publishIds)}
			>
				{copy.publish}
			</Button>
			<Button
				variant="quiet"
				size="md"
				disabled={pending || unpublishIds.length === 0}
				onClick={() => onBulkUnpublish(unpublishIds)}
			>
				{copy.unpublish}
			</Button>
		</MixedBulkBar>
	);
}
