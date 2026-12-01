import { z } from "zod";

/** Input shapes shared by the web routes and the phone app. */
export const zId = z.string().uuid();
export const zIsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const AnalyzeRequest = z.object({ caseId: zId });
export const LetterRequest = z.object({ caseId: zId, kind: z.string().max(40).default("dispute"), instructions: z.string().max(4000).default(""), target: z.string().max(300).default("") });
export const ReplyRequest = z.object({ caseId: zId, documentId: zId.optional() });
export const DeviceTokenRequest = z.object({ token: z.string().max(4096), platform: z.enum(["ios", "android"]).default("ios") });
export const DeadlineInput = z.object({ title: z.string().min(1).max(200), due_date: zIsoDate, owner: z.enum(["you", "them"]).default("you") });
