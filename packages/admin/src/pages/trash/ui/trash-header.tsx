import { Button, Icon, PageHeader } from "@monti-cms/ui";
import { Trash2 } from "lucide-react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { HeaderSearchForm } from "../../../shared/ui/header-search-form.tsx";

export interface TrashHeaderProps {
	count?: number;
	searchQuery: string;
	emptyDisabled: boolean;
	onSearchSubmit: (value: string) => void;
	onEmpty: () => void;
}

/** 휴지통 상단 단일 헤더: 제목 · 항목 수 · 검색 · `휴지통 비우기`. */
export function TrashHeader({ count, searchQuery, emptyDisabled, onSearchSubmit, onEmpty }: TrashHeaderProps) {
	const m = useMessages();
	return (
		<PageHeader
			title={m.nav.trash}
			meta={count === undefined ? undefined : m.trash.count(count)}
			actions={
				<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
					<HeaderSearchForm
						value={searchQuery}
						placeholder={m.list.searchPlaceholder}
						ariaLabel={m.trash.search}
						clearLabel={m.list.searchClose}
						onSubmit={onSearchSubmit}
					/>
					<Button variant="danger" size="md" disabled={emptyDisabled} onClick={onEmpty}>
						<Icon icon={Trash2} size="sm" />
						{m.trash.empty}
					</Button>
				</div>
			}
		/>
	);
}
