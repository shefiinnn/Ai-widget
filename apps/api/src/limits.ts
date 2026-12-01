import { HttpException, HttpStatus } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { db } from "../../../packages/db";
import { createHash } from "node:crypto";
// A bounded window is shared by all API replicas through the database.
export async function allowRequest(
  scope: string,
  subject: string,
  limit: number,
) {
  const minute = Math.floor(Date.now() / 60000);
  const subjectHash = createHash("sha256")
    .update(subject)
    .digest("hex")
    .slice(0, 32);
  const bucket = scope + ":" + subjectHash + ":" + minute;
  const result = await db.execute(
    sql`insert into ingress_windows(bucket,count,expires_at) values(${bucket},1,now()+interval '2 minutes') on conflict(bucket) do update set count=ingress_windows.count+1 where ingress_windows.count<${limit} returning count`,
  );
  if (!result.rowCount)
    throw new HttpException(
      "Please wait a minute before trying again.",
      HttpStatus.TOO_MANY_REQUESTS,
    );
}
export function startLimitMaintenance() {
  const timer = setInterval(() => {
    db.execute(sql`delete from ingress_windows where expires_at < now()`).catch(
      () => console.warn("Rate-limit cleanup deferred"),
    );
  }, 120000);
  timer.unref();
}
