/** 짧은 날: "08. 15". */
export const shortDate = (date: Date) =>
	`${String(date.getMonth() + 1).padStart(2, "0")}. ${String(date.getDate()).padStart(2, "0")}`;
