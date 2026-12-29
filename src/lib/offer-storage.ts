import "server-only";
import { cache } from "react";
import { localMode, privateFolder } from "./local-db";
import { createSupabaseServiceClient } from "./supabase/server";
import { hasSupabaseServiceEnv } from "./supabase/env";
import { planSchema, initialPlan, type Plan } from "./offer-plan";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import path from "node:path";
const file = "store-offers.json";
export const readPlan = cache(async (): Promise<Plan> => {
  if (localMode()) {
    try {
      return planSchema.parse(
        JSON.parse(await readFile(path.join(privateFolder, file), "utf8")),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return initialPlan;
      throw error;
    }
  }
  if (!hasSupabaseServiceEnv()) return initialPlan;
  const bucket = createSupabaseServiceClient().storage.from("store-settings");
  const { data, error } = await bucket.download(file);
  if (error) {
    const list = await bucket.list("", { search: file });
    if (!list.error && !list.data.some((i) => i.name === file))
      return initialPlan;
    throw error;
  }
  return planSchema.parse(JSON.parse(await data.text()));
});
export async function savePlan(plan: Plan) {
  const body = JSON.stringify(planSchema.parse(plan));
  if (localMode()) {
    await mkdir(privateFolder, { recursive: true });
    const target = path.join(privateFolder, file);
    const tmp = target + "." + crypto.randomUUID();
    await writeFile(tmp, body);
    await rename(tmp, target);
    return;
  }
  const { error } = await createSupabaseServiceClient()
    .storage.from("store-settings")
    .upload(file, body, {
      contentType: "application/json",
      upsert: true,
      cacheControl: "0",
    });
  if (error) throw error;
}
