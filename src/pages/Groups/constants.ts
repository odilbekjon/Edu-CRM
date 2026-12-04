export type StatusType = "Active" | "Archive" | "Completed";

export const GROUP_TAGS = ["New", "Popular", "VIP", "Trial"];

export const STATUS_LABEL: Record<StatusType, string> = {
  Active: "🟢 Active", Archive: "🔴 Archive", Completed: "🔵 Completed",
};
