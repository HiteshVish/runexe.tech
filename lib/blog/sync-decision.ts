export type RemoteState = "skipped" | "empty" | "unavailable" | "ok";

export type LoadDecision = {
  source: "remote" | "local" | "bundled" | "empty";
  allowPush: boolean;
};

/** Production may upload only after a real snapshot was read. An empty table is not a snapshot. */
export function productionWritesAllowed(remote: RemoteState): boolean {
  return remote === "ok";
}

/**
 * Chooses which database file to open.
 * Serverless never copies the database shipped in the deployment.
 * The first snapshot is created only by scripts/seed-blog-snapshot.ts.
 */
export function decideDatabaseLoad(input: {
  serverless: boolean;
  remote: RemoteState;
  hasLocal: boolean;
  localRevision: number;
  remoteRevision: number;
  hasBundled: boolean;
}): LoadDecision {
  if (!input.serverless) {
    if (input.hasLocal) return { source: "local", allowPush: false };
    if (input.hasBundled) return { source: "bundled", allowPush: false };
    return { source: "empty", allowPush: false };
  }

  if (productionWritesAllowed(input.remote)) {
    if (input.hasLocal && input.localRevision > input.remoteRevision) {
      return { source: "local", allowPush: true };
    }
    return { source: "remote", allowPush: true };
  }

  if (input.hasLocal) return { source: "local", allowPush: false };
  return { source: "empty", allowPush: false };
}

/**
 * Production blog writes use the compare-and-swap D1 snapshot.
 * Cloudflare KV is not a write target: two overlapping PUTs can drop a post.
 */
export function serverlessWriteStore(d1Ready: boolean): "d1" | "refused" {
  return d1Ready ? "d1" : "refused";
}

/** True when the bytes we are about to upload were based on the remote revision we last observed. */
export function pushMatchesBase(remoteRevision: number | "empty", baseRevision: number): boolean {
  if (remoteRevision === "empty") return baseRevision >= 0;
  return remoteRevision === baseRevision;
}

/**
 * Which database to open when Cloudflare D1 is not the store.
 * A newer shared copy wins. Otherwise the file already on this instance wins.
 * The database shipped with the deployment is only the starting catalog.
 */
export function chooseServerlessCatalog(input: {
  d1Configured: boolean;
  allowPush: boolean;
  hasLocal: boolean;
  localRevision: number;
  sharedRevision: number | null;
  hasBundled: boolean;
}): "shared" | "local" | "bundled" | "empty" {
  if (input.d1Configured || input.allowPush) {
    return input.hasLocal ? "local" : "empty";
  }
  if (input.sharedRevision !== null && (!input.hasLocal || input.sharedRevision >= input.localRevision)) {
    return "shared";
  }
  if (input.hasLocal) return "local";
  if (input.hasBundled) return "bundled";
  return "empty";
}
