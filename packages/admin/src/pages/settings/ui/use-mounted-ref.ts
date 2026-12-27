import { useEffect, useRef } from "react";

/** 화면이 아직 서 있는지. 늦게 도착한 응답이 떠난 화면의 상태를 건드리지 않게 할 때 본다. */
export function useMountedRef() {
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	return mountedRef;
}
