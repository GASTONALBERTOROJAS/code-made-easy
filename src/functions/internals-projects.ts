import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { dbMasterSchedule03Entrega as dbMasterSchedule } from "../db/migrations/schema";
import { isNotNull, eq, and } from "drizzle-orm";

export const getInternalsDemandProjects = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select()
    .from(dbMasterSchedule)
    .where(
      and(
        isNotNull(dbMasterSchedule.projectName),
        eq(dbMasterSchedule.itemCode, "04_3_0") // Delivery milestone
      )
    );

  const uniqueProjectsMap = new Map();
  for (const row of data) {
    const key = row.projectKey || row.projectId;
    if (!key) continue;

    if (!uniqueProjectsMap.has(key)) {
      uniqueProjectsMap.set(key, {
        projectId: key,
        projectKey: row.projectKey,
        projectName: row.projectName,
        region: row.region,
        country: row.country,
        wtgType: row.wtgType,
        wtgTotal: parseInt(row.wtgTotal || "0"),
        deliveryDate: row.deliveryDate,
      });
    } else {
      const existing = uniqueProjectsMap.get(key);
      const rowDate = row.deliveryDate ? new Date(row.deliveryDate) : null;
      const existingDate = existing.deliveryDate ? new Date(existing.deliveryDate) : null;
      if (rowDate && (!existingDate || rowDate < existingDate)) {
        existing.deliveryDate = row.deliveryDate;
      }
    }
  }

  const projects = Array.from(uniqueProjectsMap.values()).map(p => ({
    ...p,
    wtgTotal: p.wtgTotal > 0 ? p.wtgTotal : 10 // Fallback
  }));

  projects.sort((a, b) => {
    if (!a.deliveryDate) return 1;
    if (!b.deliveryDate) return -1;
    return new Date(a.deliveryDate).getTime() - new Date(b.deliveryDate).getTime();
  });

  return projects;
});
