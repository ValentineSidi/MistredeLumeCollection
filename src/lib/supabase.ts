import { createClient } from "@supabase/supabase-js";

// VITE_ env vars take precedence; the info file provides fallback values for local dev.
import {
  projectId as _infoProjectId,
  publicAnonKey as _infoAnonKey,
} from "../../utils/supabase/info";

const projectId =
  (import.meta.env.VITE_SUPABASE_PROJECT_ID as string) || _infoProjectId;
const anonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || _infoAnonKey;

// Singleton — one client instance across all renders and hot reloads
const _w = window as any;
if (!_w.__mlSupa) {
  _w.__mlSupa = createClient(`https://${projectId}.supabase.co`, anonKey);
}

export const supabase = _w.__mlSupa as ReturnType<typeof createClient>;
export const projectUrl = `https://${projectId}.supabase.co`;
export { projectId };
