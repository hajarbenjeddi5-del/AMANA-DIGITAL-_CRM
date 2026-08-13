import { GET as getAttachment, POST as postAttachment } from "@/app/messages/attachments/route";

export const dynamic = "force-dynamic";
export const GET = getAttachment;
export const POST = postAttachment;
