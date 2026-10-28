import { MondayClient, getMondayApiToken } from "./server/mondayClient";
const MARKER = "ACCEPTANCE TEST — VRO WorkForm submission";
const BOARD = "18437272176";
const sleep = (ms:number)=>new Promise(r=>setTimeout(r,ms));
async function withRetry<T>(fn:()=>Promise<T>, label:string):Promise<T>{
  for(let i=0;i<4;i++){ try{return await fn();}catch(e:any){ if(/429|COMPLEXITY_BUDGET/.test(e.message)){console.log(`  [${label}] 429, waiting 60s...`); await sleep(61000);} else throw e; } }
  throw new Error(`${label}: exhausted retries`);
}
async function main(){
  const c = new MondayClient({ apiKey: getMondayApiToken()!, apiVersion: "2026-07" });
  // DUP GUARD
  const items = await withRetry(()=>c.getItems(BOARD), "getItems");
  const existing = items.find((i:any)=>i.name?.startsWith(MARKER));
  if (existing){ console.log("DUP-GUARD: test item already exists, reusing id=%s. No new item created.", existing.id); console.log(JSON.stringify(existing,null,2)); return; }
  console.log("No existing test item among %d items. Creating exactly one.", items.length);
  // CREATE ONE
  const cols = JSON.stringify({
    short_textnjqnm5hb: "ACCEPTANCE TEST opportunity — claims intake automation",
    long_textlc1l73dj: { text: "Synthetic test submission for INN-402/403 acceptance evidence. Not a real opportunity. Advisory evaluation only; must not be approved, rejected, or advanced." },
    single_selectg2x2ggb: { label: "Not sure yet" },
    single_selectcfg664n: { label: "Efficiency" },
  });
  const created = await withRetry(()=>c.graphql<any>(`
    mutation($board: ID!, $name: String!, $cols: JSON!){
      create_item(board_id:$board, item_name:$name, column_values:$cols, create_labels_if_missing:false){ id name }
    }`, { board: BOARD, name: MARKER, cols }), "create_item");
  const newId = created.create_item.id;
  console.log("CREATED test item id=%s name=%s", newId, created.create_item.name);
  // READ BACK
  await sleep(1500);
  const item = await withRetry(()=>c.getItem(BOARD, newId), "getItem");
  console.log("\nREAD-BACK of submitted item:");
  console.log("  id:", item.id, "name:", item.name, "group:", item.group?.title);
  for (const cv of item.column_values){ if (cv.text) console.log(`  ${cv.id} [${cv.type}] = ${cv.text}`); }
  console.log("TEST_ITEM_ID=%s", newId);
}
main().then(()=>process.exit(0)).catch(e=>{console.error("ERR:",e.message);process.exit(1);});
