import { createBusinessRecord, deleteBusinessRecord, listBusinessRecords, updateBusinessRecord } from "@/lib/controllers/business-controller";

export const dynamic = "force-dynamic";
export const GET = listBusinessRecords;
export const POST = createBusinessRecord;
export const PATCH = updateBusinessRecord;
export const DELETE = deleteBusinessRecord;
