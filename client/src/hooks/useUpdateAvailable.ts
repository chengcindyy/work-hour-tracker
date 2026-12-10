import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

const STORAGE_KEY = "app-last-known-version";
const clientVersion =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0";

function getStoredVersion(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeVersion(version: string) {
  try {
    localStorage.setItem(STORAGE_KEY, version);
  } catch {}
}

async function fetchServerVersion(): Promise<{ version: string }> {
  const res = await fetch("/api/version", { cache: "no-store" });
  if (!res.ok) return { version: "0" };
  return res.json();
}

/**
 * Detects whether a newer version of the app is available.
 * Two detection paths:
 * 1. localStorage: last-seen version vs. current __APP_VERSION__ (update found after reopening the app)
 * 2. Server: current __APP_VERSION__ vs. server version (update deployed while the app is open)
 */
export function useUpdateAvailable() {
  const [updatedFromStored, setUpdatedFromStored] = useState(() => {
    if (clientVersion === "0") return false;
    const stored = getStoredVersion();
    if (stored === null) {
      storeVersion(clientVersion);
      return false;
    }
    return stored !== clientVersion;
  });

  const { data, isLoading } = useQuery({
    queryKey: ["app-version"],
    queryFn: fetchServerVersion,
    staleTime: 0,
    refetchInterval: 2 * 60 * 1000,
    retry: 1,
  });

  const serverVersion = data?.version ?? "0";
  const liveUpdate =
    !isLoading && serverVersion !== "0" && serverVersion !== clientVersion;
  const hasUpdate = updatedFromStored || liveUpdate;

  const markUpdateAcknowledged = () => {
    storeVersion(clientVersion);
    setUpdatedFromStored(false);
  };

  return { hasUpdate, isLoading, markUpdateAcknowledged };
}
