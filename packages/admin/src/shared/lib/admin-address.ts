import { createContext, useContext } from "react";

// 화면과 플러그인이 관리자 안의 자리(`/c/posts?folder=a`)를 가리키는 법. 자리를 실제 주소로 바꾸는 일은 앱의 라우터만 안다.

export interface AdminAddress {
	/** 자리를 `<a href>`에 적을 주소로 바꾼다. */
	hrefOf(path: string): string;
	/** 그 자리로 옮긴다. */
	navigate(path: string, options?: { replace?: boolean }): void;
}

export const AdminAddressContext = createContext<AdminAddress | null>(null);

/** 해시로 움직이는 관리자(데모)의 주소. */
export const hashHrefOf = (path: string) => `#${path}`;

/** 자리를 링크 주소로 바꾸는 함수. 앱 밖에 홀로 선 화면(스토리)에서는 해시 주소다. */
export const useHrefOf = (): AdminAddress["hrefOf"] => useContext(AdminAddressContext)?.hrefOf ?? hashHrefOf;
