import { projectId } from "./supabase";

export const API = `https://${projectId}.supabase.co/functions/v1/server/make-server-ba0a1e7c`;

export async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}
