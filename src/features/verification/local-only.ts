import "server-only";

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";

const QA_PROFILES = {
  phase41: { projectId: "ZevunioPhase41QA", markerVersion: 1, api: 56321, database: 56322, app: 3300, rootName: "phase-4.1-isolated" },
  phase81: { projectId: "ZevunioPhase81QA", markerVersion: 2, api: 57321, database: 57322, app: 3400, rootName: "phase-8.1-isolated" },
  phase9e1: { projectId: "ZevunioPhase9E1QA", markerVersion: 1, api: 58321, database: 58322, app: 3500, rootName: "phase-9e1-isolated" },
} as const;

function selectedQaProfile() {
  const profileName = process.env.ZEVUNIO_QA_PROFILE ?? "phase41";
  return profileName in QA_PROFILES ? QA_PROFILES[profileName as keyof typeof QA_PROFILES] : null;
}

function isMarkedIsolatedQaEnvironment(projectRoot: string) {
  const profile = selectedQaProfile();
  if (!profile) return false;
  const profileName = process.env.ZEVUNIO_QA_PROFILE ?? "phase41";
  const markerPath = resolve(projectRoot, "..", ".zevunio-disposable.json");
  if (process.env.ZEVUNIO_QA_MODE !== "1"
    || process.env.ZEVUNIO_QA_PROJECT_ID !== profile.projectId
    || (process.env.ZEVUNIO_QA_PROFILE ?? "phase41") !== profileName
    || process.env.ZEVUNIO_QA_PROJECT_ROOT !== projectRoot
    || process.env.ZEVUNIO_QA_MARKER_PATH !== markerPath
    || process.env.ZEVUNIO_LOCAL_DB_CONTAINER !== `supabase_db_${profile.projectId}`
    || process.env.NEXT_PUBLIC_APP_URL !== `http://127.0.0.1:${profile.app}`
    || !existsSync(markerPath)) return false;

  try {
    const marker = JSON.parse(readFileSync(markerPath, "utf8")) as {
      disposable?: boolean;
      markerVersion?: number;
      profile?: string;
      markerId?: string;
      projectId?: string;
      databaseContainer?: string;
      ports?: { api?: number; database?: number; app?: number };
    };
    return marker.disposable === true
      && marker.markerVersion === profile.markerVersion
      && (marker.profile ?? "phase41") === profileName
      && marker.markerId === process.env.ZEVUNIO_QA_MARKER_ID
      && marker.projectId === profile.projectId
      && marker.databaseContainer === `supabase_db_${profile.projectId}`
      && marker.ports?.api === profile.api
      && marker.ports?.database === profile.database
      && marker.ports?.app === profile.app;
  } catch {
    return false;
  }
}

/**
 * Uploads are intentionally disabled in deployed production. Local development
 * and the explicitly marked, loopback-only disposable QA project may exercise
 * the same routes, including through `next start`; the marker binds QA mode to
 * its fixed project, database container and ports.
 */
export function verificationUploadsEnabled() {
  const checkoutRoot = resolve(process.cwd());
  const configuredRoot = process.env.ZEVUNIO_QA_PROJECT_ROOT;
  const externalQaRoot = process.env.ZEVUNIO_QA_EXTERNAL_ROOT === "1";
  const projectRoot = process.env.ZEVUNIO_QA_MODE === "1" && configuredRoot
    ? resolve(configuredRoot)
    : checkoutRoot;
  const profile = selectedQaProfile();
  if (!profile) return false;
  const expectedExternalSuffix = `${sep}.qa${sep}${profile.rootName}${sep}project`;
  let projectRootMatchesConfiguration = projectRoot === checkoutRoot;
  if (externalQaRoot) {
    try {
      projectRootMatchesConfiguration = projectRoot.endsWith(expectedExternalSuffix)
        && existsSync(projectRoot)
        && realpathSync(projectRoot) === projectRoot;
    } catch {
      projectRootMatchesConfiguration = false;
    }
  }
  const productionMode = process.env.NODE_ENV === "production";
  const markedQaEnvironment = projectRootMatchesConfiguration && isMarkedIsolatedQaEnvironment(projectRoot);
  if (productionMode && !markedQaEnvironment) return false;
  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configuredUrl) return false;
  try {
    const url = new URL(configuredUrl);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) return false;
    if (url.port === "54321") return !productionMode;
    if (url.port !== String(profile.api)) return false;
    return markedQaEnvironment;
  } catch {
    return false;
  }
}
