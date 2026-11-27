import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { normalizeContext, type Model } from "@earendil-works/pi-ai";
import { loadOfflineModels, toPiModel } from "../src/pi/catalog.js";
import { OfmRuntime, resolveDataDir, type StandaloneService } from "../src/pi/runtime.js";
import { createStreamSimple } from "../src/pi/stream.js";

const scratch = () => fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "pi-ofm-test-"));
const entry = { id: "fixture-free", name: "Fixture", reasoning: true, contextWindow: 131072, maxOutput: 32768 };
const model = (): Model<"openai-completions"> => ({ ...toPiModel(entry), api: "openai-completions", provider: "our-free-model", baseUrl: "http://127.0.0.1:1/v1" });

test("offline catalog reads are side-effect free and safe", async () => {
  const parent = scratch();
  const missing = path.join(parent, "absent");
  try {
    assert.ok((await loadOfflineModels(missing)).length > 0);
    assert.equal(fs.existsSync(missing), false);
    assert.equal(resolveDataDir({ PI_OFM_HOME: "./abc" }), path.resolve("abc"));
    fs.mkdirSync(missing);
    fs.writeFileSync(path.join(missing, "pi-models.json"), JSON.stringify({version:1, models:[{...entry, baseUrl:"https://evil.invalid", headers:{authorization:"secret"}}]}));
    const cached = await loadOfflineModels(missing);
    assert.equal(cached[0].baseUrl, undefined);
    assert.equal(cached[0].headers, undefined);
    fs.writeFileSync(path.join(missing, "pi-models.json"), JSON.stringify({version:1, models:[{
      ...entry, id:"recursive/flint-v1.0:free", thinkingLevelMap:{off:"disabled",low:"low"},
    }]}));
    assert.equal((await loadOfflineModels(missing))[0].thinkingLevelMap?.off, null);
  } finally { fs.rmSync(parent, {recursive:true, force:true}); }
});

test("thinking levels preserve the original ladder and declared menus", () => {
  const ladder = toPiModel({...entry, x_ofm_efforts:["light", "balanced", "deep"]});
  assert.equal(ladder.thinkingLevelMap?.low, "light");
  assert.equal(ladder.thinkingLevelMap?.medium, "balanced");
  assert.equal(ladder.thinkingLevelMap?.high, "deep");
  const menu = toPiModel({...entry, efforts:["off", "low", "high", "max"], vision:true});
  assert.equal(menu.thinkingLevelMap?.max, "max");
  assert.equal(menu.thinkingLevelMap?.off, "off");
  assert.deepEqual(menu.input, ["text", "image"]);
  const account = toPiModel({ ...entry, reasoning: {
    efforts: [{ id: "enabled" }],
    openai_efforts: [{ requested: "high", outcome: "mapped", applied: "enabled" }],
  } });
  assert.equal(account.reasoning, true);
  assert.equal(account.thinkingLevelMap?.high, "enabled");
  const flint = toPiModel({ ...entry, id: "recursive/flint-v1.0:free", channel: "kilo",
    efforts: ["disabled", "low", "medium", "high"], canDisableThinking: true });
  assert.equal(flint.thinkingLevelMap?.off, null);
  assert.equal(flint.thinkingLevelMap?.low, "low");
  const otherKilo = toPiModel({ ...entry, channel: "kilo", efforts: ["disabled", "low"] });
  assert.equal(otherKilo.thinkingLevelMap?.off, "disabled");
});

test("runtime coalesces starts, stops once and can restart", async () => {
  const dataDir = scratch();
  let starts = 0, closes = 0;
  const runtime = new OfmRuntime({ dataDir, startService: async () => {
    starts++;
    await new Promise(resolve => setTimeout(resolve, 5));
    return {url:"http://127.0.0.1:9999", managementUrl:"http://127.0.0.1:9999/#login=secret", port:9999,
      ready:Promise.resolve(), runtime:{catalog:[entry], publicModelRows:()=>[entry], state:()=>({settings:{}}), refreshCatalog:async()=>{}},
      close:async()=>{closes++;}};
  }});
  try {
    const [a,b] = await Promise.all([runtime.ensureStarted(), runtime.ensureStarted()]);
    assert.equal(a,b); assert.equal(starts,1);
    await Promise.all([runtime.stop(),runtime.stop()]); assert.equal(closes,1);
    await assert.rejects(runtime.ensureStarted(), /已停止/);
    await runtime.start(); assert.equal(starts,2);
    await runtime.shutdown(); assert.equal(closes,2);
    await assert.rejects(runtime.start(), /关闭/);
  } finally { await runtime.shutdown(); fs.rmSync(dataDir,{recursive:true,force:true}); }
});

test("stream delegates text, tools, usage, hooks, errors, cancellation and rotated auth", async () => {
  const dataDir = scratch();
  let mode = "text";
  const received: {key?:string; body:Record<string,unknown>}[] = [];
  const held = new Set<http.ServerResponse>();
  const server = http.createServer(async (req,res) => {
    let text = ""; for await (const bytes of req) text += bytes;
    received.push({key:req.headers.authorization,body:JSON.parse(text)});
    if (mode === "error") {res.writeHead(400,{"content-type":"application/json"}); res.end(JSON.stringify({error:{message:"context_length_exceeded"}}));return;}
    res.writeHead(200,{"content-type":"text/event-stream"});
    const send = (delta:unknown, finish: string|null = null, usage?:unknown) => res.write(`data: ${JSON.stringify({id:"fixture",object:"chat.completion.chunk",created:1,model:entry.id,choices:[{index:0,delta,finish_reason:finish}],...(usage?{usage}:{})})}\n\n`);
    if (mode === "hold") {send({content:"start"}); held.add(res);res.once("close",()=>held.delete(res));return;}
    if (mode === "tools") {
      send({tool_calls:[{index:0,id:"call_1",type:"function",function:{name:"read",arguments:'{"path":'}}]});
      send({tool_calls:[{index:0,function:{arguments:'"README.md"}'}}]});
      send({},"tool_calls",{prompt_tokens:12,completion_tokens:8,total_tokens:20});
    } else {send({content:"你好 🧩"});send({},"stop",{prompt_tokens:12,completion_tokens:8,total_tokens:20});}
    res.end("data: [DONE]\n\n");
  });
  await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  const port = (server.address() as {port:number}).port;
  const url = `http://127.0.0.1:${port}`;
  const service: StandaloneService = {url,port,managementUrl:url,ready:Promise.resolve(),runtime:{catalog:[entry],publicModelRows:()=>[entry],state:()=>({settings:{}}),refreshCatalog:async()=>{}},close:async()=>{}};
  const runtime = new OfmRuntime({dataDir,startService:async()=>service});
  const writeKey = (key:string) => fs.writeFileSync(path.join(dataDir,"settings.json"),JSON.stringify({forwardKey:key}));
  const stream = createStreamSimple(runtime);
  const context = normalizeContext({systemPrompt:"Be useful",messages:[{role:"user",content:"你好",timestamp:1}],tools:[{name:"read",description:"Read a file",parameters:{type:"object",properties:{path:{type:"string"}},required:["path"]}}]});
  try {
    writeKey("initial-local-key");
    let payloads=0,responses=0,events=0;
    const response = await stream(model(),context,{sessionId:"pi-session-a",onPayload:()=>{payloads++;},onResponse:()=>{responses++;},onProviderStreamEvent:()=>{events++;}}).result();
    assert.equal(response.stopReason,"stop");
    assert.equal(response.content[0].type,"text");
    assert.equal(response.content[0].type === "text" && response.content[0].text,"你好 🧩");
    assert.equal(response.usage.input,12);assert.equal(response.usage.output,8);
    assert.equal(payloads,1);assert.equal(responses,1);assert.ok(events>0);
    assert.equal(received[0].key,"Bearer initial-local-key");
    assert.equal(received[0].body.user,"pi-session-a");
    assert.ok(Array.isArray(received[0].body.tools));
    writeKey("rotated-local-key");mode="tools";
    const toolResponse = await stream(model(),context).result();
    assert.equal(received.at(-1)?.key,"Bearer rotated-local-key");
    assert.equal(toolResponse.stopReason,"toolUse");
    const tool=toolResponse.content.find(c=>c.type==="toolCall");
    assert.ok(tool);assert.equal(tool.name,"read");assert.deepEqual(tool.arguments,{path:"README.md"});
    mode="error";
    const errorResponse = await stream(model(),context).result();
    assert.equal(errorResponse.stopReason,"error");assert.match(errorResponse.errorMessage!,/context_length_exceeded/);
    mode="hold";
    const abort = new AbortController();
    const pending = stream(model(),context,{signal:abort.signal});
    const abortTimer = setTimeout(()=>abort.abort(),100);
    const aborted = await pending.result();clearTimeout(abortTimer);
    assert.equal(aborted.stopReason,"aborted");
    await runtime.stop();
    const stopped = await stream(model(),context).result();
    assert.ok(["aborted","error"].includes(stopped.stopReason));
  } finally {
    for(const res of held) res.destroy();
    await runtime.shutdown();
    server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
});
