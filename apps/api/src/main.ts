import 'reflect-metadata';
import 'dotenv/config';
import {Controller,Module,Get,Post,Put,Body,Headers,Param,Query,Res,Req,Catch,ArgumentsHost,UseFilters,BadRequestException} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import type {Response,Request} from 'express';
import {resolve} from 'node:path';
import {z,ZodError} from 'zod';
import {cart,catalogue,changeCart,details,sessionToken,visitor} from './commerce';
import {acceptTurn,executeTurn,history} from './chat';
import {checkout,paymentsReady,reconcile,verify,webhook} from './payments';
import {providerMode} from './provider';
import {pool} from '../../../packages/db';
@Catch(ZodError)
class ValidationFilter {catch(_:ZodError,host:ArgumentsHost){host.switchToHttp().getResponse<Response>().status(400).json({message:'Invalid request parameters.'});}}
@Controller('v1')
@UseFilters(new ValidationFilter())
class Api {
 @Get('health') async health(){await pool.query('select 1');return {status:'ok',provider:providerMode==='groq'&&!process.env.GROQ_API_KEY?'catalogue':providerMode,checkout:paymentsReady};}
 @Post('sessions') session(@Body() body:unknown){z.object({merchant:z.literal('frequency')}).parse(body);return sessionToken();}
 @Get('products') products(@Query('q') q='',@Query('max') max?:string){return catalogue(z.string().max(100).parse(q),max===undefined?undefined:z.coerce.number().int().nonnegative().parse(max));}
 @Get('products/:id') detail(@Param('id') id:string){return details(id);}
 @Get('cart') async bag(@Headers('authorization') auth:string){return cart(await visitor(auth));}
 @Put('cart/:product') async change(@Headers('authorization') auth:string,@Param('product') product:string,@Body() body:unknown){
 return changeCart(await visitor(auth),product,z.object({quantity:z.number().int().min(0).max(20)}).parse(body).quantity,'set');}
 @Get('messages') async messages(@Headers('authorization') auth:string){return (await history(await visitor(auth))).reverse().map(({id,prompt,reply})=>({id,prompt,reply}));}
 @Post('messages') async message(@Headers('authorization') auth:string,@Body() body:unknown,@Res() res:Response){
 const {clientMessageId,text}=z.object({clientMessageId:z.uuid(),text:z.string().trim().min(1).max(700)}).parse(body);
 const turn=await acceptTurn(await visitor(auth),clientMessageId,text);
 res.status(200).set({'Content-Type':'application/x-ndjson','Cache-Control':'no-store','X-Accel-Buffering':'no'}).flushHeaders();
 try{await executeTurn(turn,event=>{if(!res.destroyed)res.write(JSON.stringify(event)+'\n');});}
 catch{if(!res.destroyed)res.write(JSON.stringify({type:'error',text:'Reply interrupted. Reload your history or retry later.'})+'\n');}
 finally{res.end();}
 }
 @Post('checkout') async pay(@Headers('authorization') auth:string,@Body() body:unknown){return checkout(await visitor(auth),z.object({attempt:z.uuid()}).parse(body).attempt);}
 @Get('orders/:id') async order(@Headers('authorization') auth:string,@Param('id') id:string){const row=await reconcile(await visitor(auth),z.uuid().parse(id));return {id:row.id,status:row.status,amount:row.amount};}
 @Post('orders/:id/verify') async finish(@Headers('authorization') auth:string,@Param('id') id:string,@Body() body:unknown){const v=z.object({payment:z.string().max(128),signature:z.string().length(64)}).parse(body);const row=await verify(await visitor(auth),z.uuid().parse(id),v.payment,v.signature);return {status:row.status};}
 @Post('webhooks/razorpay') hook(@Req() req:Request&{rawBody?:Buffer},@Headers('x-razorpay-signature') signature:string,@Headers('x-razorpay-event-id') event:string){if(!req.rawBody)throw new BadRequestException();return webhook(req.rawBody,signature||'',event);}
}
@Module({controllers:[Api]})class AppModule{}
async function main(){
 const app=await NestFactory.create<NestExpressApplication>(AppModule,{rawBody:true});
 app.enableCors({origin:[process.env.STOREFRONT_ORIGIN||'http://localhost:5173',process.env.WIDGET_ORIGIN||'http://localhost:5174']});
 app.useStaticAssets(resolve('apps/storefront/public/photos'),{prefix:'/photos/'});
 await app.listen(Number(process.env.PORT||3001),'127.0.0.1');
}
main().catch(e=>{console.error(e);process.exitCode=1});
