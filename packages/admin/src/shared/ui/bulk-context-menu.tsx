import { createContext, type ReactNode, useContext } from "react";

// 둘 이상 고른 상태에서 선택된 행·타일을 우클릭할 때 보여 줄 일괄 컨텍스트 메뉴.
// ContextMenu의 Portal은 메뉴를 열 때만 마운트되므로, 선택 수가 바뀌어도 닫힌 형제 행·타일은 다시 그리지 않는다.

const BulkContextMenuContext = createContext<ReactNode>(null);

export function BulkContextMenuProvider({ menu, children }: { menu: ReactNode; children: ReactNode }) {
	return <BulkContextMenuContext value={menu}>{children}</BulkContextMenuContext>;
}

/** 선택된 행·타일에서 일괄 메뉴가 있으면 그것을, 아니면 단건 메뉴를 보여 준다. */
export function RowContextMenu({ selected, single }: { selected: boolean; single: ReactNode }) {
	const bulkMenu = useContext(BulkContextMenuContext);
	return <>{selected && bulkMenu ? bulkMenu : single}</>;
}
