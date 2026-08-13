import { GET as getMessages, POST as postMessage } from "@/app/messages/route";

export const dynamic = "force-dynamic";
export const GET = getMessages;
export const POST = postMessage;
