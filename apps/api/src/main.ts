import "reflect-metadata";
import "dotenv/config";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { resolve } from "node:path";
import { Api } from "./api.controller";
import { startLimitMaintenance } from "./limits";
@Module({ controllers: [Api] })
class AppModule {}
async function main() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  app.enableCors({
    origin: [
      process.env.STOREFRONT_ORIGIN || "http://localhost:5173",
      process.env.WIDGET_ORIGIN || "http://localhost:5174",
    ],
  });
  app.useStaticAssets(resolve("apps/storefront/public/photos"), {
    prefix: "/photos/",
  });
  startLimitMaintenance();
  if (process.env.VERCEL) {
    await app.listen(Number(process.env.PORT || 3000));
  } else {
    await app.listen(
      Number(process.env.PORT || 3001),
      process.env.HOST || "127.0.0.1",
    );
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
