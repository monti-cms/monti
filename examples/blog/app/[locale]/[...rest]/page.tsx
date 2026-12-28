import { notFound } from "next/navigation";

// 다른 길이 받지 않는 모든 주소. 루트 레이아웃이 여럿이라 `app/not-found.tsx`가 없어서, 사이트의 404 페이지를 여기서 부른다.
export default function Page() {
	notFound();
}
