import { isIP, SocketAddress } from "node:net";
import { isPublicIpLiteral } from "./rules";

/** 실제 Node 연결 주소로 해석할 수 있는 IP를 공개 대역 규칙으로 판정한다. DNS 응답 원문 자체는 바꾸지 않는다. */
export function isPublicNetworkAddress(address: string): boolean {
	const family = isIP(address);
	if (family === 0) return false;
	try {
		// Node의 연결 주소 해석을 거쳐 scope를 제외한 숫자 주소를 얻는다.
		return isPublicIpLiteral(new SocketAddress({ address, family: family === 4 ? "ipv4" : "ipv6" }).address);
	} catch {
		return false;
	}
}
