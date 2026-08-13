import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function CalendarRoute() {
  // The CRM dashboard uses hash-based internal navigation.
  // Keep /calendar as a friendly URL, but redirect it into the mounted CRM shell.
  redirect("/#/calendar");
}
