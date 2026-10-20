import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import WebSocket from "ws";

export async function browserHarness() {
  const profile = await mkdtemp(join(tmpdir(), "allianz-disclosure-ui-"));
  const process = spawn("/repl/tools/bin/chromium", ["--headless", "--no-sandbox", "--disable-dev-shm-usage",
    "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  let socket, sequence = 0;
  const pending = new Map(), errors = [], handlers = [];
  const close = async () => { socket?.close(); process.kill("SIGTERM"); await pause(200); await rm(profile, { recursive: true, force: true }); };
  try {
    let port;
    for (let n = 0; n < 100; n++) {
      try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; } catch { await pause(100); }
    }
    if (!port) throw new Error("Chromium did not start");
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
    socket.on("message", raw => {
      const message = JSON.parse(raw.toString());
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      const request = pending.get(message.id);
      if (request) { pending.delete(message.id); clearTimeout(request.timer); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); }
      for (const handler of handlers) void Promise.resolve(handler(message)).catch(e => errors.push(e.message));
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, 30000);
      pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
      const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const wait = async (expression, label) => {
      for (let n = 0; n < 150; n++) { if (await evaluate(expression)) return; await pause(150); }
      throw new Error(`UI did not settle: ${label}; ${await evaluate("location.href")}; ${await evaluate("document.querySelector('[data-testid=\"allianz-report-updates\"]')?.innerText || document.body.innerText.slice(-3000)")}`);
    };
    const click = async expression => {
      await evaluate(`(${expression}).scrollIntoView({block:'center',behavior:'instant'})`); await pause(450);
      const point = await evaluate(`(() => {const r=(${expression}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
    };
    const setInput = (name, value) => evaluate(`(() => {
      const label=[...document.querySelectorAll('[data-testid="allianz-report-updates"] label')].find(e=>e.firstChild?.textContent.trim()===${JSON.stringify(name)});
      const e=label?.querySelector('input,select,textarea'); if(!e) throw Error('Input missing: '+${JSON.stringify(name)});
      const prototype=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype,'value').set.call(e,${JSON.stringify(String(value))});
      e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    await send("Page.enable"); await send("Runtime.enable");
    return { send, evaluate, wait, click, setInput, errors, onEvent: handler => handlers.push(handler), close };
  } catch (error) { await close(); throw error; }
}
