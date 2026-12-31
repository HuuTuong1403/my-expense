"use client";

import { useQuery } from "@tanstack/react-query";
import { listGroupsAction } from "@/actions/groups";

export const GROUPS_QUERY_KEY = ["groups"];
/** Prefix of the queries holding one group's sheet. */
export const GROUP_SHEET_QUERY_KEY = ["group-sheet"];

export function useGroups() {
  return useQuery({
    queryKey: GROUPS_QUERY_KEY,
    queryFn: async () => {
      const result = await listGroupsAction();
      if (!result.success || !result.data) {
        throw new Error("Không tải được danh sách nhóm");
      }
      return result.data;
    },
  });
}
