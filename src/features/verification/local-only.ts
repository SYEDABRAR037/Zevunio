import "server-only";

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const QA_PROJECT_ID = "ZevunioPhase41QA";
const QA_PORTS = { api: 56321, database: 56322, app: 3300 } as const;
const QA_CONTAINER = `supabase_db_${QA_PROJECT_ID}`;

function isMarkedIsolatedQaEnvironment(projectRoot: string) {
  const markerPath = resolve(projectRoot, "..", ".zevunio-disposable.json");
  if (process.env.ZEVUNIO_QA_MODE !== "1"
    || process.env.ZEVUNIO_QA_PROJECT_ID !== QA_PROJECT_ID
    || process.env.ZEVUNIO_QA_PROJECT_ROOT !== projectRoot
    || process.env.ZEVUNIO_QA_MARKER_PATH !== markerPath
    || process.env.ZEVUNIO_LOCAL_DB_CONTAINER !== QA_CONTAINER
    || process.env.NEXT_PUBLIC_APP_URL !== `http://127.0.0.1:${QA_PORTS.app}`
    || !existsSync(markerPath)) return false;

  try {
    const marker = JSON.parse(readFileSync(markerPath, "utf8")) as {
      disposable?: boolean;
      markerVersion?: number;
      markerId?: string;
      projectId?: string;
      databaseContainer?: string;
      ports?: { api?: number; database?: number; app?: number };
    };
    return marker.disposable === true
      && marker.markerVersion === 1
      && marker.markerId === process.env.ZEVUNIO_QA_MARKER_ID
      && marker.projectId === QA_PROJECT_ID
      && marker.databaseContainer === QA_CONTAINER
      && marker.ports?.api === QA_PORTS.api
      && marker.ports?.database === QA_PORTS.database
      && marker.ports?.app === QA_PORTS.app;
  } catch {
    return false;
  }
}

/**
 * Uploads are intentionally disabled in production. Outside production they
 * are enabled only for the ordinary local Supabase stack or the separately
 * marked disposable Phase 4.1 QA project.
 */
export function verificationUploadsEnabled() {
  if (process.env.NODE_ENV === "production") return false;
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;
  try {
    const url = new URL(configuredUrl);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) return false;
    if (url.port === "54321") return true;
    if (url.port !== String(QA_PORTS.api)) return false;
    return isMarkedIsolatedQaEnvironment(resolve(process.cwd()));
  } catch {
    return false;
  }
}
