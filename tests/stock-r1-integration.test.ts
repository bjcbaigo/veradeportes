// Integration fixture: actual app handlers + Supabase JS client + embedded PostgreSQL,
// and a Google Sheets Values API fixture. No production connections; auth transport
// and TanStack server-function transport are substituted, not the business logic.
import { test, expect, mock } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const run = PGLITE_MODULE ? test : test.skip;

run("R1 integrated lifecycle, validation, permissions, catalog and recovery", async () => {
  const {PGlite} = await import(PGLITE_MODULE!);
  const db = new PGlite();
  const realFetch = globalThis.fetch;
  const savedEnv = {...process.env};
  const adminId = randomUUID(), otherId = randomUUID();
  const fakeSheet = "TEST_STOCK_R1_ONLY";
  const serviceKey = "fixture-service-role";
  const adminToken = "fixture-admin-token", viewerToken = "fixture-viewer-token";
  const sheets: Record<string,string[][]> = {
    Productos: [
      ["ID","Nombre","Categoria","Precio","Descripcion","Imagen_URL","Activo","Destacado","Imagenes_Extra","SKU","Marca","Color","Ideal_Para","Sellos","Talles","Genero","Precio_Anterior","Ficha_ID"],
      ["OLD-A","Zapatilla histórica","Zapatillas","69000","","https://fixture.invalid/a.png","TRUE","FALSE","","A","Marca","","","","40|41","","","OLD-FICHA-A"],
      ["OLD-B","Producto histórico","Accesorios","35000","","https://fixture.invalid/b.png","TRUE","FALSE","","B","Marca","","","","","","","OLD-FICHA-B"],
      ["OLD-C","Histórico oculto","Zapatillas","70000","","https://fixture.invalid/c.png","FALSE","FALSE","","C","Marca","","","","41","","","OLD-FICHA-C"],
    ],
    PRODUCTOS_ADMIN: [["ID"],["FICHA-TEST"],["FICHA-FAIL"],["OLD-FICHA-A"]],
  };
  const original = structuredClone(sheets.Productos.slice(1));
  const writes: {method:string,range:string}[] = [];
  let sheetFailure = false, failUpdateRange = "", failUpdateValue = "", stockFailure = false, failCommand = false, checks=0, outsideCalls=0;
  const eq=(value:any,expected:any)=>{expect(value).toEqual(expected);checks++};
  const reject=async (fn:()=>Promise<any>, pattern?:RegExp)=>{await expect(fn()).rejects.toThrow(pattern);checks++};
  const json=(body:any,status=200)=>Response.json(body,{status});
  const col=(s:string)=>[...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
  function parseRange(range:string) {
    const m=/^([^!]+)!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(range);
    if(!m)throw Error("Unexpected Sheets range "+range);
    const tab=sheets[m[1]];
    if(!tab)throw Error("Unexpected fixture tab "+m[1]);
    return {tab,r1:Number(m[3])-1,c1:col(m[2]),r2:Number(m[5]??m[3])-1,c2:col(m[4]??m[2])};
  }
  function readSheet(range:string) {
    const {tab,r1,c1,r2,c2}=parseRange(range);
    const values=tab.slice(r1,r2+1).map(row=> {
      const a=row.slice(c1,c2+1);
      while(a.length&&!a.at(-1))a.pop();
      return a;
    });
    while(values.length&&!values.at(-1)!.length)values.pop();
    return values;
  }
  // The only accepted network destinations are these fixtures. A production URL or key aborts.
  globalThis.fetch = (async (input:any,init?:RequestInit)=>{
    const request = new Request(input,init);const url=new URL(request.url);
    const authorization=request.headers.get("authorization");
    if(url.hostname==="connector-gateway.lovable.dev" && url.pathname.includes("/spreadsheets/"+fakeSheet+"/values/")) {
      if(authorization!=="Bearer fixture-lovable"||request.headers.get("x-connection-api-key")!=="fixture-sheets")throw Error("Wrong fixture credentials");
      let range=decodeURIComponent(url.pathname.split("/values/")[1]);
      const append=range.endsWith(":append");
      if(append)range=range.slice(0,-7);
      if(request.method==="GET")return json({values:readSheet(range)});
      if(append&&request.method==="POST"){
        if(sheetFailure){sheetFailure=false;return json({error:"simulated write rejection"},400);}
        const {tab}=parseRange(range);
        const {values}=await request.json() as any;
        tab.push(...values.map((r:any[])=>r.map(String)));
        writes.push({method:"append",range});return json({updates:{updatedRows:values.length}});
      }
      if(request.method==="PUT"){
        const {values}=await request.json() as any;
        if(range===failUpdateRange && (!failUpdateValue || values[0][0]===failUpdateValue)){failUpdateRange="";failUpdateValue="";return json({error:"simulated cell write rejection"},400);}
        const {tab,r1,c1}=parseRange(range);
        for(let i=0;i<values.length;i++){
          while(tab.length<=r1+i)tab.push([]);
          for(let j=0;j<values[i].length;j++)tab[r1+i][c1+j]=String(values[i][j]??"");
        }
        writes.push({method:"update",range});return json({updatedRows:values.length});
      }
      throw Error("Unexpected Sheets method "+request.method);
    }
    if(url.hostname==="supabase-r1.invalid" && url.pathname.startsWith("/rest/v1/")) {
      const endpoint=url.pathname.slice("/rest/v1/".length);
      if(endpoint==="rpc/has_role"){
        const body=await request.json() as any;
        return json(authorization==="Bearer "+adminToken && body._user_id===adminId && body._role==="admin");
      }
      if(authorization!=="Bearer "+serviceKey)return json({message:"denied",code:"42501"},403);
      if(stockFailure)return json({message:"fixture database unavailable",code:"PGRST116"},400);
      try {
        if(endpoint==="rpc/vd_stock_command_r1") {
          if(failCommand){failCommand=false;return json({message:"fixture command unavailable",code:"PGRST116"},400);}
          const p=await request.json() as any;
          const {rows}=await db.query("select public.vd_stock_command_r1($1,$2,$3,$4,$5,$6,$7) as r",
          [p.p_id,p.p_request,p.p_actor,p.p_action,p.p_counts===null?null:JSON.stringify(p.p_counts),p.p_size,p.p_quantity]);
          return json(rows[0].r);
        }
        if(endpoint==="vd_inventory_r1") {
          const filter=url.searchParams.get("product_id")??"";
          if(!filter.startsWith("in.("))throw Error("Missing id filter");
          const ids=filter.slice(4,-1).split(",").map(x=>x.replace(/^"|"$/g,""));
          const placeholders=ids.map((_,i)=>"$"+(i+1)).join(",");
          const {rows}=await db.query("select product_id,counts,paused from public.vd_inventory_r1 where product_id in ("+placeholders+")",ids);
          return json(rows);
        }
        if(endpoint==="vd_inventory_events_r1") {
          const filter=url.searchParams.get("product_id")??"";
          if(!filter.startsWith("eq."))throw Error("Missing history filter");
          const {rows}=await db.query("select request_id,action,size,quantity,created_at,counts_before,counts_after from public.vd_inventory_events_r1 where product_id=$1 order by created_at desc limit 30",[filter.slice(3)]);
          return json(rows);
        }
      }catch(e:any){return json({message:e.message,code:e.code??"XX000"},400);}
      throw Error("Unexpected Supabase endpoint "+endpoint);
    }
    outsideCalls++;throw Error("Network forbidden in this test: "+url.hostname);
  }) as typeof fetch;
  try {
    Object.assign(process.env,{LOVABLE_API_KEY:"fixture-lovable",GOOGLE_SHEETS_API_KEY:"fixture-sheets",PRODUCTS_SHEET_ID:fakeSheet,
      SUPABASE_URL:"https://supabase-r1.invalid",SUPABASE_SERVICE_ROLE_KEY:serviceKey,SUPABASE_PUBLISHABLE_KEY:"fixture-public"});
    await db.exec("create role anon;create role authenticated;create role service_role bypassrls;");
    await db.exec(readFileSync(new URL("../supabase/migrations/20261226190112_stock_publication_r1.sql",import.meta.url),"utf8"));
    await db.exec("set role service_role;");
    // Execute real .inputValidator / .handler. Transport is substituted, not access-policy logic.
    mock.module("@tanstack/react-start",()=>({
      createServerFn:()=>{let validate=(d:any)=>d;let authenticated=false;
        const builder={
          middleware:(_m:any)=>{authenticated=true;return builder;},
          inputValidator:(fn:any)=>{validate=fn;return builder;},
          handler:(fn:any)=>async(args:any={})=>{
            if(authenticated&&!args.context)throw Error("Unauthorized");
            return fn({data:validate(args.data),context:args.context});
          }
        };return builder;
      },
      createMiddleware:()=>({server:(_fn:any)=>({fixtureAuth:true})}),
      useServerFn:(fn:any)=>(args:any)=>fn({...args,context:adminCtx}),
    }));
    const adminCtx={userId:adminId,supabase:createClient("https://supabase-r1.invalid","fixture-public",{global:{headers:{Authorization:"Bearer "+adminToken}},auth:{persistSession:false,autoRefreshToken:false}})};
    const viewerCtx={userId:otherId,supabase:createClient("https://supabase-r1.invalid","fixture-public",{global:{headers:{Authorization:"Bearer "+viewerToken}},auth:{persistSession:false,autoRefreshToken:false}})};
    const {publicarEnLanding}=await import("../src/lib/admin-cargas.functions");
    const {listSheetProducts,updateSheetProduct}=await import("../src/lib/sheet-products.functions");
    const {getStockR1,changeStockR1,checkPublicStockR1}=await import("../src/lib/stock-r1.functions");
    const appPublish=publicarEnLanding as any, appList=listSheetProducts as any, change=changeStockR1 as any, get=getStockR1 as any, check=checkPublicStockR1 as any, update=updateSheetProduct as any;
    const pubData={producto_rowIndex:2,nombre:"Zapatilla Prueba R1",categoria:"Zapatillas",precio:"89000",imagen_url:"https://fixture.invalid/test.png",talles:"40|41",sku:"SKU-TEST"};
    const publish=(extra:any,context=adminCtx)=>appPublish({context,data:{...pubData,...extra}});
    const move=(id:string,action:string,extra:any={},context=adminCtx)=>change({context,data:{id,request:randomUUID(),action,...extra}});
    const row=async(id:string)=>(await appList()).find((p:any)=>p.id===id);
    const cart=(id:string,size:string,quantity=1)=>check({data:[{id,size,quantity}]});
    const inventory=async(id:string)=>(await get({context:adminCtx,data:{id}})).inventory;
    // Legacy baseline (active and inactive) remains identical.
    eq((await appList()).filter((p:any)=>p.activo).map((p:any)=>p.id),["OLD-A","OLD-B"]);
    eq((await row("OLD-A")).estado_stock,"sin_relevar");
    await reject(()=>appPublish({data:{...pubData,stock:{"40":1,"41":1}}}),/Unauthorized/);
    await reject(()=>publish({stock:{"40":1,"41":1}},viewerCtx),/No autorizado/);
    await reject(()=>publish({}),/Ingresá cantidades|Completá/);
    await reject(()=>publish({stock:{"40":0,"41":0}}),/al menos/);
    await reject(()=>publish({precio:"0",stock:{"40":1,"41":1}}),/precio válido/);
    await reject(()=>publish({stock:{"40":1}}),/cada talle/);
    await reject(()=>publish({talles:"",stock:{Único:1}}),/cada talle/);
    eq(writes.length,0);
    eq(sheets.Productos.length,4);
    // Publish using actual server handler and actual SQL command.
    const result=await publish({stock:{"40":2,"41":1}});
    const id=result.id;
    eq(result.ok,true);
    eq(sheets.Productos[4][18],"R1");
    eq(sheets.Productos[4][17],"FICHA-TEST");
    eq(sheets.PRODUCTOS_ADMIN[1][13],"PUBLICADO");
    eq((await row(id)).activo,true);
    eq((await row(id)).talles_disponibles,"40|41");
    eq((await inventory(id)).counts,{"40":2,"41":1});
    eq((await cart(id,"40",2)).ok,true);
    eq((await cart(id,"40",3)).ok,false);
    eq((await check({data:[{id,size:"40",quantity:1},{id,size:"40",quantity:2}]})).ok,false);
    eq((await inventory(id)).counts,{"40":2,"41":1}); // no reservation
    await reject(()=>move(id,"sale",{size:"40",quantity:1},viewerCtx),/No autorizado/);
    await reject(()=>get({context:viewerCtx,data:{id}}),/No autorizado/);
    const request=randomUUID();
    await move(id,"sale",{size:"40",quantity:2,request});
    await move(id,"sale",{size:"40",quantity:2,request}); // same request id
    eq((await inventory(id)).counts,{"40":0,"41":1});
    eq((await row(id)).talles_disponibles,"41");
    eq((await cart(id,"40")).ok,false);
    await reject(()=>move(id,"sale",{size:"40",quantity:1}),/insuficiente/i);
    await move(id,"sale",{size:"41",quantity:1});
    eq((await row(id)).estado_stock,"agotado");
    eq((await row(id)).activo,false);
    eq((await cart(id,"41")).ok,false);
    await reject(()=>publish({stock:{"40":2,"41":1}}),/pausada|stock disponible/);
    await reject(()=>move(id,"resume"),/sin stock/i);
    // Replenishment not automatic reactivation.
    await move(id,"restock",{size:"40",quantity:2});
    eq((await row(id)).estado_stock,"pausado");
    eq((await row(id)).activo,false);
    eq((await cart(id,"40")).ok,false);
    await move(id,"resume");
    eq((await row(id)).activo,true);
    eq((await row(id)).talles_disponibles,"40");
    eq((await cart(id,"40",2)).ok,true);
    // Edit/republish preserves current stock and same ID/link.
    const updated=await publish({precio:"91000",stock:{"40":99,"41":99}});
    eq(updated.id,id);eq(updated.updated,true);
    eq((await inventory(id)).counts,{"40":2,"41":0});
    eq((await row(id)).precio,"91000");
    eq(sheets.Productos.filter(r=>r[17]==="FICHA-TEST").length,1);
    const history=await get({context:adminCtx,data:{id}});
    eq(history.history.length,5); // init, 2 sales, restock, resume
    eq(history.history.filter((e:any)=>e.request_id===request).length,1);
    stockFailure=true;
    eq((await row(id)).estado_stock,"error");
    eq((await row(id)).activo,false);
    eq((await cart(id,"40")).ok,false);
    eq((await row("OLD-A")).activo,true);
    stockFailure=false;
    eq((await row(id)).activo,true);
    eq(sheets.Productos.slice(1,4),original);
    // Inactive legacy cannot bypass stock with a direct activation.
    const old=await row("OLD-C");
    await reject(()=>update({context:adminCtx,data:{...old,activo:true}}),/stock registrado/);
    eq((await row("OLD-C")).activo,false);
    // A Sheet failure after initial inventory doesn't publish, and retry uses same ID.
    sheetFailure=true;
    await reject(()=>publish({producto_rowIndex:3,nombre:"Prueba fallo",stock:{"40":1,"41":0}}),/Sheets append/);
    eq(sheets.Productos.filter(r=>r[17]==="FICHA-FAIL").length,0);
    const retried=await publish({producto_rowIndex:3,nombre:"Prueba fallo",stock:{"40":1,"41":0}});
    eq(retried.id,"L-FICHA-FAIL");eq(sheets.Productos.filter(r=>r[17]==="FICHA-FAIL").length,1);
    eq((await inventory(retried.id)).counts,{"40":1,"41":0});
    eq((await get({context:adminCtx,data:{id:retried.id}})).history.length,1);
    // The alternate MCP publication/editor also cannot bypass the inventory gate.
    mock.module("@lovable.dev/mcp-js",()=>({defineTool:(config:any)=>config}));
    const mcpPublish=(await import("../src/lib/mcp/tools/publish-landing-product")).default as any;
    const mcpUpdate=(await import("../src/lib/mcp/tools/update-landing-product")).default as any;
    const mcpCtx={isAuthenticated:()=>true,getToken:()=>adminToken,getUserId:()=>adminId};
    const mcpViewer={isAuthenticated:()=>true,getToken:()=>viewerToken,getUserId:()=>otherId};
    const mcpData={nombre:"Zapatilla MCP de prueba",categoria:"Zapatillas",precio:"80000",imagen_url:"https://fixture.invalid/mcp.png",talles:"42"};
    eq((await mcpPublish.handler({...mcpData,stock:{"42":1}},mcpViewer)).isError,true);
    await reject(()=>mcpPublish.handler({...mcpData,stock:{"42":0}},mcpCtx),/al menos/);
    const mcpResult=await mcpPublish.handler({...mcpData,stock:{"42":1}},mcpCtx);
    const mcpId=mcpResult.structuredContent.id;
    eq((await row(mcpId)).activo,true);
    eq((await row(mcpId)).talles_disponibles,"42");
    eq((await inventory(mcpId)).counts,{"42":1});
    const mcpIndex=sheets.Productos.findIndex(r=>r[0]===mcpId)+1;
    // Two competing sales requests: at most one succeeds; never negative.
    const competing=await Promise.allSettled([move(mcpId,"sale",{size:"42",quantity:1}),move(mcpId,"sale",{size:"42",quantity:1})]);
    eq(competing.filter(x=>x.status==="fulfilled").length,1);
    eq(competing.filter(x=>x.status==="rejected").length,1);
    eq((await inventory(mcpId)).counts,{"42":0});
    eq((await row(mcpId)).activo,false);
    await mcpUpdate.handler({rowIndex:mcpIndex,activo:false},mcpCtx);
    await reject(()=>mcpUpdate.handler({rowIndex:mcpIndex,activo:true},mcpCtx),/stock disponible|pausada/);
    await reject(async()=>update({context:viewerCtx,data:{...(await row("OLD-B")),activo:true}}),/No autorizado/);
    eq((await row("OLD-B")).activo,true);
    // Historic real count can explicitly pause entire product, never infer zero before it.
    // Fail after the actual database transaction, before either of the sheet synchronizations.
    // Optional real React mounting, using a DOM fixture and the same application handlers.
    // Start with the saved request (as after a reload) and wait for history from PostgreSQL.
    const retryMovement=async(id:string,movement:any)=>{
      if(!process.env.DOM_MODULE)return move(id,movement.action,movement);
      const {Window}=await import(process.env.DOM_MODULE);
      const win=new Window({url:"https://fixture.invalid/admin-cargas"});
      const restore=new Map<string,PropertyDescriptor|undefined>();
      for(const [name,value] of Object.entries({window:win,document:win.document,navigator:win.navigator,IS_REACT_ACT_ENVIRONMENT:true})){
        restore.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
        Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
      }
      const React=await import("react");
      const {createRoot}=await import("react-dom/client");
      const {QueryClient,QueryClientProvider}=await import("@tanstack/react-query");
      const {StockR1Dialog}=await import("../src/components/studio/StockR1");
      const qc=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
      const element=win.document.createElement("div");win.document.body.appendChild(element);
      const root=createRoot(element as any);
      const storageKey="vera-stock-r1-pending:"+id;
      win.sessionStorage.setItem(storageKey,JSON.stringify(movement));
      const eventually=async(predicate:()=>boolean)=>{
        for(let i=0;i<100&&!predicate();i++)await React.act(async()=>{await new Promise(r=>setTimeout(r,10));});
        expect(predicate()).toBe(true);checks++;
      };
      try{
        const product=await row(id);
        await React.act(async()=>{root.render(React.createElement(QueryClientProvider,{client:qc},React.createElement(StockR1Dialog,{product,onClose:()=>{}})));});
        await eventually(()=>Boolean(qc.getQueryData(["inventory-r1",id])) && !element.textContent?.includes("Consultando stock"));
        eq(JSON.parse(win.sessionStorage.getItem(storageKey)??"null")?.request,movement.request);
        const retry=Array.from(element.querySelectorAll("button")).find((b:any)=>b.textContent?.includes("Reintentar mismo movimiento")) as any;
        eq(Boolean(retry&&!retry.disabled),true);
        await React.act(async()=>retry.click());
        await eventually(()=>win.sessionStorage.getItem(storageKey)===null);
        await eventually(()=>!element.textContent?.includes("Hay un movimiento pendiente"));
      }finally{
        await React.act(async()=>root.unmount());qc.clear();await win.happyDOM.close();
        for(const [name,descriptor] of restore){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete (globalThis as any)[name];}
      }
    };
    const initRequest=randomUUID();
    failUpdateRange="Productos!S2";failUpdateValue="R1";
    await reject(()=>move("OLD-A","init",{counts:{"40":0,"41":0},request:initRequest}),/Sheets update/);
    eq(sheets.Productos[1][18],"R1-PENDIENTE");
    eq((await inventory("OLD-A")).counts,{"40":0,"41":0});
    eq((await get({context:adminCtx,data:{id:"OLD-A"}})).history.filter((e:any)=>e.request_id===initRequest).length,1);
    eq((await row("OLD-A")).activo,false);
    stockFailure=true;
    eq((await row("OLD-A")).activo,false);
    eq((await cart("OLD-A","40")).ok,false);
    stockFailure=false;
    await retryMovement("OLD-A",{action:"init",counts:{"40":0,"41":0},request:initRequest});
    eq(sheets.Productos[1][18],"R1");
    eq((await get({context:adminCtx,data:{id:"OLD-A"}})).history.length,1);
    eq((await row("OLD-A")).activo,false);
    eq((await row("OLD-B")).activo,true);
    await move("OLD-C","init",{counts:{"41":1}});
    eq((await row("OLD-C")).activo,false);
    const resumeRequest=randomUUID();
    failUpdateRange="Productos!G4";
    await reject(()=>move("OLD-C","resume",{request:resumeRequest}),/Sheets update/);
    eq(sheets.Productos[3][6],"FALSE");
    eq((await inventory("OLD-C")).paused,false);
    eq((await get({context:adminCtx,data:{id:"OLD-C"}})).history.filter((e:any)=>e.request_id===resumeRequest).length,1);
    eq((await row("OLD-C")).activo,false);
    await retryMovement("OLD-C",{action:"resume",request:resumeRequest});
    eq(sheets.Productos[3][6],"TRUE");
    eq((await row("OLD-C")).activo,true);
    eq((await get({context:adminCtx,data:{id:"OLD-C"}})).history.length,2);
    eq((await inventory("OLD-C")).counts,{"41":1});
    // If the preliminary marker fails, no stock transaction may execute.
    const oldBRequest=randomUUID();
    failUpdateRange="Productos!S3";
    await reject(()=>move("OLD-B","init",{counts:{Único:1},request:oldBRequest}),/Sheets update/);
    eq(await inventory("OLD-B"),null);
    eq((await row("OLD-B")).activo,true);
    // If the DB command fails after the pending marker: not published, retry remains possible.
    failCommand=true;
    await reject(()=>move("OLD-B","init",{counts:{Único:1},request:oldBRequest}),/fixture command unavailable/);
    eq(sheets.Productos[2][18],"R1-PENDIENTE");
    eq(await inventory("OLD-B"),null);
    eq((await row("OLD-B")).activo,false);
    eq((await cart("OLD-B","Único")).ok,false);
    await move("OLD-B","init",{counts:{Único:1},request:oldBRequest});
    eq(sheets.Productos[2][18],"R1");
    eq((await get({context:adminCtx,data:{id:"OLD-B"}})).history.length,1);
    eq((await row("OLD-B")).activo,true);
    // The linked legacy republish path must use the same pre-marker before its initial stock.
    sheets.Productos.push(["OLD-D","Histórico republicación","Zapatillas","60000","","https://fixture.invalid/d.png","TRUE","FALSE","","D","Marca","","","","40","","","OLD-FICHA-D"]);
    const dIndex=sheets.Productos.length; sheets.PRODUCTOS_ADMIN.push(["OLD-FICHA-D"]);
    const dAdminIndex=sheets.PRODUCTOS_ADMIN.length;
    failCommand=true;
    const dPayload={producto_rowIndex:dAdminIndex,talles:"40",stock:{"40":2}};
    await reject(()=>publish(dPayload),/fixture command unavailable/);
    eq(sheets.Productos[dIndex-1][18],"R1-PENDIENTE");
    eq((await row("OLD-D")).activo,false);
    stockFailure=true;eq((await cart("OLD-D","40")).ok,false);stockFailure=false;
    const dResult=await publish(dPayload);
    eq(dResult.id,"OLD-D");
    eq(sheets.Productos[dIndex-1][18],"R1");
    eq((await row("OLD-D")).activo,true);
    eq((await inventory("OLD-D")).counts,{"40":2});
    eq((await get({context:adminCtx,data:{id:"OLD-D"}})).history.length,1);
    eq(outsideCalls,0);
    console.log("INTEGRATION_R1_OK",JSON.stringify({checks,fixtureSheetsWrites:writes.length,productionRequests:outsideCalls,finalProduct:id,active:(await row(id)).activo,stock:(await inventory(id)).counts}));
  } finally {
    globalThis.fetch=realFetch;
    for(const k of Object.keys(process.env))if(!(k in savedEnv))delete process.env[k];
    Object.assign(process.env,savedEnv);
    mock.restore();
    await db.close();
  }
}, {timeout:120000});
