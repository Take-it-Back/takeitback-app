"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys, type Api } from "./index";

/** TanStack Query hooks shared by web and mobile. Each takes the api made by createApi(client). */
export const useCases = (api: Api) => useQuery({ queryKey: queryKeys.cases(), queryFn: () => api.cases() });
export const useCase = (api: Api, id: string) => useQuery({ queryKey: queryKeys.case(id), queryFn: () => api.caseById(id), enabled: Boolean(id) });
export const useDeadlines = (api: Api, caseId?: string) => useQuery({ queryKey: queryKeys.deadlines(caseId), queryFn: () => api.deadlines(caseId) });
export const useLetters = (api: Api, caseId: string) => useQuery({ queryKey: queryKeys.letters(caseId), queryFn: () => api.letters(caseId), enabled: Boolean(caseId) });
export const useProfile = (api: Api, userId: string) => useQuery({ queryKey: queryKeys.profile(userId), queryFn: () => api.profile(userId), enabled: Boolean(userId) });

export function useToggleDeadline(api: Api) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => api.toggleDeadline(id, done),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["deadlines"] }),
  });
}
