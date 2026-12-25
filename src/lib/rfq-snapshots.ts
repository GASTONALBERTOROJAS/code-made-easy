export interface RfqDrawingModelSnapshot {
  modelName: string;
  towerCode: string;
  drawingNoIec: string | null;
  drawingNoDibt: string | null;
  drawingRevision: string | null;
  statusCode: string | null;
  statusLabel: string | null;
  anchorCageDrawing: string | null;
  sourceFile?: string | null;
  companionFile?: string | null;
  documentDate?: string | null;
  sourceType?: string | null;
  maturityStage?: string | null;
}

export interface RfqDrawingSnapshot {
  capturedAt: string;
  models: RfqDrawingModelSnapshot[];
}

export interface TcoSnapshotFieldDiff {
  field: string;
  label: string;
  sentValue: string;
  currentValue: string;
}

export interface DrawingSnapshotModelDiff {
  modelName: string;
  towerCode: string;
  sentDrawing: string;
  currentDrawing: string;
  sentRevision: string | null;
  currentRevision: string | null;
  sentStatus: string | null;
  currentStatus: string | null;
}

export interface RfqCatalogUpdateAlert {
  isFrozen: boolean;
  hasAnyUpdate: boolean;
  hasTcoUpdate: boolean;
  hasDrawingUpdate: boolean;
  tcoDiffs: TcoSnapshotFieldDiff[];
  drawingDiffs: DrawingSnapshotModelDiff[];
  summaryLabel: string | null;
}

export interface TowerDrawingResolutionLike {
  towerCode: string;
  drawingNoIec: string | null;
  drawingNoDibt: string | null;
  drawingRevision: string | null;
  statusCode: string | null;
  statusLabel: string | null;
  anchorCageDrawing: string | null;
  sourceFile?: string | null;
  companionFile?: string | null;
  documentDate?: string | null;
  sourceType?: string | null;
  maturityStage?: string | null;
}

export interface TcoSnapshotSpecsLike {
  tcoRevision?: string | null;
  paintingSystem?: string | null;
  turbineModel?: string | null;
  towerVariant?: string | null;
  climateVariant?: string | null;
  elevator?: string | null;
  fallArrest?: string | null;
  doorLock?: string | null;
  openDoorDetection?: string | null;
  aviationLights?: string | null;
  aviationMarking?: string | null;
  anchorCage?: string | null;
  scrutonCoils?: string | null;
  localContent?: string | null;
  sourcingRestrictions?: string | null;
  gridCode?: string | null;
  environmentalProtection?: string | null;
}

export interface TcoSnapshotLike {
  tcoFile?: string | null;
  status?: string | null;
  revisions?: string[];
  specs?: TcoSnapshotSpecsLike | null;
  activeOptions?: Array<{ name?: string | null; status?: string | null }> | null;
}

export interface RfqFreezeStateInput {
  accessToken?: string | null;
  dispatchedToEmail?: string | null;
  submittedAt?: string | null;
  status?: string | null;
}

const FROZEN_RFQ_STATUSES = new Set(["cotizado", "adjudicado"]);

/**
 * Determines whether an RFQ's TCO and Engineering Drawing baseline is frozen (immutable).
 * Once an RFQ is dispatched to a supplier (portal token or dispatch email exists) or
 * quoted/awarded, its baseline can never be overwritten. Updating TCO or Drawing requires
 * creating a new RFQ.
 */
export function isRfqSnapshotFrozen(rfq: RfqFreezeStateInput | null | undefined): boolean {
  if (!rfq) return false;
  if (rfq.accessToken && rfq.accessToken.trim().length > 0) return true;
  if (rfq.dispatchedToEmail && rfq.dispatchedToEmail.trim().length > 0) return true;
  if (rfq.submittedAt && String(rfq.submittedAt).trim().length > 0) return true;
  const normalizedStatus = (rfq.status || "").trim().toLowerCase();
  if (FROZEN_RFQ_STATUSES.has(normalizedStatus)) return true;
  return false;
}

/**
 * Splits a multi-model RFQ/project tower string (e.g. "Tower N163 TS125-06 (10) | Tower N163 TS118-03 (4)")
 * into clean, deduplicated tower model names.
 */
export function extractModelNamesFromRfqModelString(modelString?: string | null): string[] {
  if (!modelString || !modelString.trim()) return [];
  const parts = modelString
    .split(/\s*[|,;]\s*/)
    .map((segment) => segment.replace(/\(\s*\d+(?:\.\d+)?\s*\)\s*$/, "").trim())
    .filter((segment) => segment.length > 0);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique;
}

function extractCanonicalTowerCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(
    /\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:-\d+)?|TC\d+[A-Z]?(?:-\d+)?|TH\d+(?:-\d+)?|R\d+(?:-\d+)?)\b/
  );
  return match ? match[1] : cleaned;
}

/**
 * Builds an immutable drawing snapshot payload from a resolved tower-drawing lookup map.
 */
export function buildDrawingSnapshotFromMap(
  modelNames: string[],
  resolvedMap: Record<string, TowerDrawingResolutionLike | undefined>,
  capturedAtIso: string = new Date().toISOString()
): RfqDrawingSnapshot | null {
  const uniqueNames = Array.from(
    new Set(modelNames.map((n) => n.trim()).filter((n) => n.length > 0))
  );
  if (uniqueNames.length === 0) return null;

  const models: RfqDrawingModelSnapshot[] = [];
  for (const modelName of uniqueNames) {
    const res = resolvedMap[modelName];
    if (!res) continue;
    models.push({
      modelName,
      towerCode: res.towerCode || extractCanonicalTowerCode(modelName),
      drawingNoIec: res.drawingNoIec ?? null,
      drawingNoDibt: res.drawingNoDibt ?? null,
      drawingRevision: res.drawingRevision ?? null,
      statusCode: res.statusCode ?? null,
      statusLabel: res.statusLabel ?? null,
      anchorCageDrawing: res.anchorCageDrawing ?? null,
      sourceFile: res.sourceFile ?? null,
      companionFile: res.companionFile ?? null,
      documentDate: res.documentDate ?? null,
      sourceType: res.sourceType ?? null,
      maturityStage: res.maturityStage ?? null,
    });
  }

  return {
    capturedAt: capturedAtIso,
    models,
  };
}

/**
 * Looks up a tower model inside a frozen drawing snapshot by exact name,
 * case-insensitive name, or canonical tower code.
 */
export function lookupDrawingInSnapshot(
  snapshot: RfqDrawingSnapshot | null | undefined,
  modelName: string
): RfqDrawingModelSnapshot | null {
  if (!snapshot || !Array.isArray(snapshot.models) || snapshot.models.length === 0) {
    return null;
  }
  const target = modelName.trim().toLowerCase();
  if (!target) return snapshot.models[0] ?? null;

  const exact = snapshot.models.find((m) => m.modelName.trim().toLowerCase() === target);
  if (exact) return exact;

  const targetCode = extractCanonicalTowerCode(modelName);
  const byCode = snapshot.models.find(
    (m) =>
      m.towerCode.trim().toUpperCase() === targetCode ||
      extractCanonicalTowerCode(m.modelName) === targetCode
  );
  if (byCode) return byCode;

  return snapshot.models.length === 1 ? snapshot.models[0] : null;
}

/**
 * Formats a single drawing model entry into a concise display label (e.g. "E00012345 (Rev 02)").
 */
export function formatDrawingEntryLabel(
  entry:
    | Pick<
        RfqDrawingModelSnapshot,
        "drawingNoIec" | "drawingNoDibt" | "drawingRevision" | "sourceFile"
      >
    | null
    | undefined
): string {
  if (!entry) return "—";
  const iec = entry.drawingNoIec?.trim() || null;
  const dibt = entry.drawingNoDibt?.trim() || null;
  const rev = entry.drawingRevision?.trim() || null;

  let base = "";
  if (iec && dibt && iec !== dibt) {
    base = `IEC: ${iec} / DIBt: ${dibt}`;
  } else {
    base = iec || dibt || "";
  }
  if (!base) {
    const fileFallback = entry.sourceFile?.trim() || "";
    return fileFallback || "—";
  }
  return rev ? `${base} (Rev ${rev})` : base;
}

/**
 * Formats an entire drawing snapshot into a compact string for tables and headers.
 */
export function formatDrawingSnapshotSummary(
  snapshot: RfqDrawingSnapshot | null | undefined
): string | null {
  if (!snapshot || !Array.isArray(snapshot.models) || snapshot.models.length === 0) {
    return null;
  }
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const m of snapshot.models) {
    const label = formatDrawingEntryLabel(m);
    if (label === "—") continue;
    const text = snapshot.models.length > 1 ? `${m.towerCode}: ${label}` : label;
    if (!seen.has(text)) {
      seen.add(text);
      parts.push(text);
    }
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * Resolves which TCO and Drawing snapshots should be persisted when saving/updating an RFQ.
 * Enforces strict immutability: once an existing RFQ is frozen, its persisted snapshots
 * are never replaced by newer catalog data.
 */
export function resolveImmutableSnapshotsOnSave<TTco>(params: {
  existingRfq: (RfqFreezeStateInput & {
    tcoSnapshot?: TTco | null;
    drawingSnapshot?: RfqDrawingSnapshot | null;
  }) | null;
  incomingTco: TTco | null;
  incomingDrawing: RfqDrawingSnapshot | null;
}): {
  tcoSnapshot: TTco | null;
  drawingSnapshot: RfqDrawingSnapshot | null;
  preservedFrozen: boolean;
} {
  const existing = params.existingRfq;
  const frozen = isRfqSnapshotFrozen(existing);

  if (frozen && existing) {
    return {
      tcoSnapshot: existing.tcoSnapshot ?? params.incomingTco ?? null,
      drawingSnapshot: existing.drawingSnapshot ?? params.incomingDrawing ?? null,
      preservedFrozen: true,
    };
  }

  return {
    tcoSnapshot: params.incomingTco ?? existing?.tcoSnapshot ?? null,
    drawingSnapshot: params.incomingDrawing ?? existing?.drawingSnapshot ?? null,
    preservedFrozen: false,
  };
}

const TCO_TRACKED_SPECS: Array<{ key: keyof TcoSnapshotSpecsLike; label: string }> = [
  { key: "tcoRevision", label: "TCO Revision" },
  { key: "paintingSystem", label: "Painting System" },
  { key: "turbineModel", label: "Turbine Model" },
  { key: "towerVariant", label: "Tower Variant" },
  { key: "climateVariant", label: "Climate Variant" },
  { key: "elevator", label: "Service Lift / Elevator" },
  { key: "fallArrest", label: "Fall Arrest" },
  { key: "doorLock", label: "Door Lock" },
  { key: "openDoorDetection", label: "Open Door Detection" },
  { key: "aviationLights", label: "Aviation Lights" },
  { key: "aviationMarking", label: "Aviation Marking" },
  { key: "anchorCage", label: "Anchor Cage" },
  { key: "scrutonCoils", label: "Scruton Coils" },
  { key: "localContent", label: "Local Content" },
  { key: "sourcingRestrictions", label: "Sourcing Restrictions" },
  { key: "gridCode", label: "Grid Code" },
  { key: "environmentalProtection", label: "Environmental Protection" },
];

function normalizeCompareValue(value?: string | null): string {
  if (!value) return "";
  return value.trim().replace(/\s+/g, " ");
}

function displayOrDash(value?: string | null): string {
  const normalized = normalizeCompareValue(value);
  return normalized.length > 0 ? normalized : "—";
}

function summarizeActiveOptions(tco: TcoSnapshotLike | null | undefined): string {
  if (!tco || !Array.isArray(tco.activeOptions) || tco.activeOptions.length === 0) {
    return "";
  }
  const names = Array.from(
    new Set(
      tco.activeOptions
        .filter((o) => !o.status || o.status.toUpperCase() === "YES")
        .map((o) => normalizeCompareValue(o.name))
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));
  return names.join(", ");
}

/**
 * Compares a frozen RFQ's TCO and Engineering Drawing snapshots against the current
 * live master catalog to alert Nordex users when newer revisions exist.
 * Never mutates the RFQ; purely diagnostic for Nordex Procurement visibility.
 */
export function compareSnapshotsAgainstCurrentCatalog(params: {
  isFrozen: boolean;
  sentTco: TcoSnapshotLike | null | undefined;
  currentTco: TcoSnapshotLike | null | undefined;
  sentDrawing: RfqDrawingSnapshot | null | undefined;
  currentDrawing: RfqDrawingSnapshot | null | undefined;
}): RfqCatalogUpdateAlert {
  const empty: RfqCatalogUpdateAlert = {
    isFrozen: params.isFrozen,
    hasAnyUpdate: false,
    hasTcoUpdate: false,
    hasDrawingUpdate: false,
    tcoDiffs: [],
    drawingDiffs: [],
    summaryLabel: null,
  };

  if (!params.isFrozen) {
    return empty;
  }

  const tcoDiffs: TcoSnapshotFieldDiff[] = [];
  const sentTco = params.sentTco ?? null;
  const currentTco = params.currentTco ?? null;

  if (sentTco && currentTco) {
    const sentFile = normalizeCompareValue(sentTco.tcoFile);
    const currFile = normalizeCompareValue(currentTco.tcoFile);
    if (sentFile !== currFile) {
      tcoDiffs.push({
        field: "tcoFile",
        label: "TCO Document",
        sentValue: displayOrDash(sentFile),
        currentValue: displayOrDash(currFile),
      });
    }

    for (const spec of TCO_TRACKED_SPECS) {
      const sentVal = normalizeCompareValue(sentTco.specs?.[spec.key]);
      const currVal = normalizeCompareValue(currentTco.specs?.[spec.key]);
      if (sentVal !== currVal) {
        tcoDiffs.push({
          field: `specs.${spec.key}`,
          label: spec.label,
          sentValue: displayOrDash(sentVal),
          currentValue: displayOrDash(currVal),
        });
      }
    }

    const sentOpts = summarizeActiveOptions(sentTco);
    const currOpts = summarizeActiveOptions(currentTco);
    if (sentOpts !== currOpts) {
      tcoDiffs.push({
        field: "activeOptions",
        label: "Active TCO Options",
        sentValue: displayOrDash(sentOpts),
        currentValue: displayOrDash(currOpts),
      });
    }
  } else if (!sentTco && currentTco && normalizeCompareValue(currentTco.tcoFile)) {
    tcoDiffs.push({
      field: "tcoFile",
      label: "TCO Document",
      sentValue: "Not linked when sent",
      currentValue: displayOrDash(currentTco.tcoFile),
    });
  }

  const drawingDiffs: DrawingSnapshotModelDiff[] = [];
  const hasRecordedDrawingSnapshot = Boolean(params.sentDrawing);
  const sentModels = params.sentDrawing?.models ?? [];
  const currentModels = params.currentDrawing?.models ?? [];

  if (hasRecordedDrawingSnapshot && sentModels.length > 0 && currentModels.length > 0) {
    for (const sent of sentModels) {
      const curr = lookupDrawingInSnapshot(params.currentDrawing, sent.modelName);
      if (!curr) continue;

      const sentIec = normalizeCompareValue(sent.drawingNoIec);
      const currIec = normalizeCompareValue(curr.drawingNoIec);
      const sentDibt = normalizeCompareValue(sent.drawingNoDibt);
      const currDibt = normalizeCompareValue(curr.drawingNoDibt);
      const sentRev = normalizeCompareValue(sent.drawingRevision);
      const currRev = normalizeCompareValue(curr.drawingRevision);
      const sentStatus = normalizeCompareValue(sent.statusCode);
      const currStatus = normalizeCompareValue(curr.statusCode);
      const sentAnchor = normalizeCompareValue(sent.anchorCageDrawing);
      const currAnchor = normalizeCompareValue(curr.anchorCageDrawing);
      const hasRecordedSourceFile = sent.sourceFile !== undefined;
      const sentSourceFile = normalizeCompareValue(sent.sourceFile);
      const currSourceFile = normalizeCompareValue(curr.sourceFile);

      if (
        sentIec !== currIec ||
        sentDibt !== currDibt ||
        sentRev !== currRev ||
        sentStatus !== currStatus ||
        sentAnchor !== currAnchor ||
        (hasRecordedSourceFile && sentSourceFile !== currSourceFile)
      ) {
        drawingDiffs.push({
          modelName: sent.modelName,
          towerCode: sent.towerCode || curr.towerCode,
          sentDrawing: formatDrawingEntryLabel(sent),
          currentDrawing: formatDrawingEntryLabel(curr),
          sentRevision: sent.drawingRevision ?? null,
          currentRevision: curr.drawingRevision ?? null,
          sentStatus: sent.statusLabel || sent.statusCode || null,
          currentStatus: curr.statusLabel || curr.statusCode || null,
        });
      }
    }
  } else if (hasRecordedDrawingSnapshot && sentModels.length === 0 && currentModels.length > 0) {
    // Alert when an RFQ was explicitly frozen with zero drawings at dispatch and the catalog now has one
    for (const curr of currentModels) {
      const currLabel = formatDrawingEntryLabel(curr);
      if (currLabel !== "—") {
        drawingDiffs.push({
          modelName: curr.modelName,
          towerCode: curr.towerCode,
          sentDrawing: "Not available when sent",
          currentDrawing: currLabel,
          sentRevision: null,
          currentRevision: curr.drawingRevision ?? null,
          sentStatus: null,
          currentStatus: curr.statusLabel || curr.statusCode || null,
        });
      }
    }
  }

  const hasTcoUpdate = tcoDiffs.length > 0;
  const hasDrawingUpdate = drawingDiffs.length > 0;
  const hasAnyUpdate = hasTcoUpdate || hasDrawingUpdate;

  const summaryLabel =
    hasTcoUpdate && hasDrawingUpdate
      ? "TCO & Drawing Updated"
      : hasTcoUpdate
        ? "TCO Updated"
        : hasDrawingUpdate
          ? "Drawing Updated"
          : null;

  return {
    isFrozen: true,
    hasAnyUpdate,
    hasTcoUpdate,
    hasDrawingUpdate,
    tcoDiffs,
    drawingDiffs,
    summaryLabel,
  };
}
