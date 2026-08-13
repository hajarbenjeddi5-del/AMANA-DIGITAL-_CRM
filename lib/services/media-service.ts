export const WORKSPACE_STORAGE_LIMIT_BYTES = 10 * 1024 ** 3;

type Asset = {
  sizeBytes: number;
  clientId?: number | null;
  projectId?: number | null;
  mimeType: string;
};

// Pure domain functions keep storage calculations consistent across the API,
// sidebar storage indicator, and future reporting controllers.
export function summarizeStorage(assets: Asset[]) {
  const usedBytes = assets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
  return {
    totalBytes: WORKSPACE_STORAGE_LIMIT_BYTES,
    usedBytes,
    remainingBytes: Math.max(WORKSPACE_STORAGE_LIMIT_BYTES - usedBytes, 0),
  };
}

export function storageBreakdown(assets: Asset[], key: "clientId" | "projectId" | "mimeType") {
  const totals = new Map<string, number>();
  for (const asset of assets) {
    const label = key === "mimeType" ? asset.mimeType.split("/")[0] || "other" : String(asset[key] ?? "Unlinked");
    totals.set(label, (totals.get(label) ?? 0) + asset.sizeBytes);
  }
  return [...totals].map(([label, bytes]) => ({ label, bytes })).sort((a, b) => b.bytes - a.bytes);
}
