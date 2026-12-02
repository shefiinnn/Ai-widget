import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Headers,
  Param,
  Query,
  Res,
  Req,
  Catch,
  ArgumentsHost,
  UseFilters,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";

import type { Response, Request } from "express";

import { z, ZodError } from "zod";
import { DrizzleQueryError } from "drizzle-orm";
import {
  cart,
  catalogue,
  changeCart,
  details,
  sessionToken,
  visitor,
} from "./commerce";
import { acceptTurn, deleteChat, executeTurn, history } from "./chat";
import {
  checkout,
  paymentsReady,
  reconcile,
  verify,
  webhook,
} from "./payments";
import { configured, providerMode } from "./provider";
import { allowRequest } from "./limits";
import { pool } from "../../../packages/db";
@Catch(ZodError)
class ValidationFilter {
  catch(_: ZodError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(400)
      .json({ message: "Invalid request parameters." });
  }
}
@Catch(DrizzleQueryError)
class StorageFilter {
  private lastLog = 0;
  catch(error: DrizzleQueryError, host: ArgumentsHost) {
    if (Date.now() - this.lastLog > 60000) {
      this.lastLog = Date.now();
      const cause = error.cause as { code?: string } | undefined;
      console.warn("Storage request failed", {
        code: cause?.code || "connection",
        waiting: pool.waitingCount,
      });
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(503)
      .json({ message: "Storage is temporarily busy. Please retry." });
  }
}
@Controller("v1")
@UseFilters(new ValidationFilter(), new StorageFilter())
export class Api {
  @Get("benchmark/stats") stats() {
    if (providerMode !== "simulator") throw new NotFoundException();
    return {
      rss: process.memoryUsage().rss,
      cpu: process.cpuUsage(),
      pool: pool.totalCount,
      waiting: pool.waitingCount,
    };
  }
  @Get("health") async health() {
    await pool.query("select 1");
    return {
      status: "ok",
      provider:
        ["groq", "openrouter"].includes(providerMode) && !configured
          ? "catalogue"
          : providerMode,
      checkout: paymentsReady,
    };
  }
  @Post("sessions") async session(@Req() req: Request, @Body() body: unknown) {
    await allowRequest("bootstrap", req.ip || "local", 180);
    z.object({ merchant: z.literal("frequency") }).parse(body);
    return sessionToken();
  }
  @Get("products") products(@Query("q") q = "", @Query("max") max?: string) {
    return catalogue(
      z.string().max(100).parse(q),
      max === undefined
        ? undefined
        : z.coerce.number().int().nonnegative().parse(max),
    );
  }
  @Get("products/:id") detail(@Param("id") id: string) {
    return details(id);
  }
  @Get("cart") async bag(@Headers("authorization") auth: string) {
    return cart(await visitor(auth));
  }
  @Post("cart/:product") async add(
    @Headers("authorization") auth: string,
    @Param("product") product: string,
    @Body() body: unknown,
  ) {
    const session = await visitor(auth);
    const { quantity, action } = z
      .object({ quantity: z.number().int().min(1).max(20), action: z.uuid() })
      .parse(body);
    return changeCart(
      session,
      product,
      quantity,
      "add",
      session + "/" + action,
    );
  }
  @Put("cart/:product") async change(
    @Headers("authorization") auth: string,
    @Param("product") product: string,
    @Body() body: unknown,
  ) {
    return changeCart(
      await visitor(auth),
      product,
      z.object({ quantity: z.number().int().min(0).max(20) }).parse(body)
        .quantity,
      "set",
    );
  }
  @Get("messages") async messages(@Headers("authorization") auth: string) {
    return (await history(await visitor(auth)))
      .reverse()
      .map(({ id, prompt, reply }) => ({ id, prompt, reply }));
  }
  @Delete("messages") async clearMessages(
    @Headers("authorization") auth: string,
  ) {
    return deleteChat(await visitor(auth));
  }
  @Delete("messages/:id") async deleteMessage(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
  ) {
    return deleteChat(await visitor(auth), z.uuid().parse(id));
  }
  @Post("messages") async message(
    @Headers("authorization") auth: string,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    const { clientMessageId, text, replaces } = z
      .object({
        clientMessageId: z.uuid(),
        text: z.string().trim().min(1).max(700),
        replaces: z.uuid().optional(),
      })
      .parse(body);
    const session = await visitor(auth);
    await allowRequest("messages", session, 240);
    const turn = await acceptTurn(session, clientMessageId, text, replaces);
    res
      .status(200)
      .set({
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      })
      .flushHeaders();
    try {
      await executeTurn(turn, (event) => {
        if (!res.destroyed) res.write(JSON.stringify(event) + "\n");
      });
    } catch {
      if (!res.destroyed)
        res.write(
          JSON.stringify({
            type: "error",
            text: "Reply interrupted. Reload your history or retry later.",
          }) + "\n",
        );
    } finally {
      res.end();
    }
  }
  @Post("checkout") async pay(
    @Headers("authorization") auth: string,
    @Body() body: unknown,
  ) {
    return checkout(
      await visitor(auth),
      z.object({ attempt: z.uuid() }).parse(body).attempt,
    );
  }
  @Get("orders/:id") async order(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
  ) {
    const row = await reconcile(await visitor(auth), z.uuid().parse(id));
    return { id: row.id, status: row.status, amount: row.amount };
  }
  @Post("orders/:id/verify") async finish(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        payment: z.string().max(128),
        signature: z.string().length(64),
      })
      .parse(body);
    const row = await verify(
      await visitor(auth),
      z.uuid().parse(id),
      v.payment,
      v.signature,
    );
    return { status: row.status };
  }
  @Post("webhooks/razorpay") hook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers("x-razorpay-signature") signature: string,
    @Headers("x-razorpay-event-id") event: string,
  ) {
    if (!req.rawBody) throw new BadRequestException();
    return webhook(req.rawBody, signature || "", event);
  }
}
