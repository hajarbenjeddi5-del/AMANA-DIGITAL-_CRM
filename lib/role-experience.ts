export type ExperienceRole = "ADMIN" | "SUPERVISOR" | "PROJECT_MANAGER" | "CONTENT_MANAGER" | "DESIGNER" | "INTERN" | "EMPLOYEE" | "CLIENT";

/** Canonical product visibility policy. API permissions remain authoritative;
 * this map keeps the workspace focused and prevents irrelevant navigation. */
export const roleExperience: Record<ExperienceRole, {
  label: string;
  modules: readonly string[];
  focus: "agency" | "delivery" | "content" | "client";
}> = {
  ADMIN: { label: "Agency administration", modules: ["Dashboard", "Clients", "Projects", "Tasks", "Team", "Chat", "Calendar", "Activity"], focus: "agency" },
  SUPERVISOR: { label: "Agency supervision", modules: ["Dashboard", "Clients", "Projects", "Tasks", "Team", "Chat", "Calendar", "Activity"], focus: "agency" },
  PROJECT_MANAGER: { label: "Client & project management", modules: ["Dashboard", "Clients", "Projects", "Tasks", "Team", "Chat", "Calendar"], focus: "client" },
  CONTENT_MANAGER: { label: "Content production", modules: ["Dashboard", "Projects", "Tasks", "Chat", "Calendar"], focus: "content" },
  DESIGNER: { label: "Assigned delivery workspace", modules: ["Dashboard", "Projects", "Tasks", "Chat", "Calendar"], focus: "delivery" },
  INTERN: { label: "Assigned delivery workspace", modules: ["Dashboard", "Projects", "Tasks", "Chat", "Calendar"], focus: "delivery" },
  EMPLOYEE: { label: "Assigned delivery workspace", modules: ["Dashboard", "Projects", "Tasks", "Chat", "Calendar"], focus: "delivery" },
  CLIENT: { label: "Client workspace", modules: ["Dashboard", "Projects", "Calendar"], focus: "client" },
};
