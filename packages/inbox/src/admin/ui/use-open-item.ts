import { useEffect, useRef, useState } from "react";
import { useInboxUi } from "./inbox-context.tsx";
import { itemPath } from "./item-text.ts";

/** 열린 조각. 주소의 `?item=`을 따르고, 고치던 것이 있으면 옮기기 전에 묻는다. */
export function useOpenItem(search: string) {
	const { api } = useInboxUi();
	const requested = new URLSearchParams(search).get("item");
	const [openId, setOpenId] = useState(requested);
	const leave = useRef(async () => true);
	const followed = useRef(requested);
	useEffect(() => {
		if (followed.current === requested) return;
		followed.current = requested;
		if (requested === null) return;
		void leave.current().then((left) => left && setOpenId(requested));
	}, [requested]);
	return {
		openId,
		leave,
		open: setOpenId,
		/** 창을 연 채 다른 조각으로 넘긴다. 주소로 연 창이면 주소도 보고 있는 조각으로 바꿔, 새로고침해도 그 조각이 열린다. */
		move: (id: string) => {
			setOpenId(id);
			if (requested === null) return;
			followed.current = id;
			api.navigate(itemPath(id), { replace: true });
		},
		close: () => {
			setOpenId(null);
			if (requested !== null) api.navigate("/p/inbox/inbox", { replace: true });
		},
	};
}
