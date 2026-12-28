/** 저장을 기다리는 미리보기 탭들. 주소를 받지 못한 탭은 어떻게 끝나든 닫힌다. */
export function createPreviewTabs() {
	const waiting = new Set<Window>();
	const release = (tab: Window) => {
		if (waiting.delete(tab)) tab.close();
	};
	return {
		/** `save`가 글을 주면 `open`에 넘긴다. 저장하지 못했거나, 어느 쪽이든 오류를 던지거나, 그사이 `closeAll`이 불렸으면 탭을 닫는다. */
		show: async <T>(tab: Window | null, save: () => Promise<T | null | undefined>, open: (saved: T) => void) => {
			if (tab) waiting.add(tab);
			try {
				const saved = await save();
				if (!saved || (tab && !waiting.has(tab))) return;
				open(saved);
				if (tab) waiting.delete(tab);
			} finally {
				if (tab) release(tab);
			}
		},
		closeAll: () => waiting.forEach(release),
	};
}
