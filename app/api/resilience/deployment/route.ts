import { readFile, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const exec = promisify(execFile);
const app = "/opt/russian-forest-sklad";
const marker = "/var/lib/rl-sklad-deploy/current";
const sha = (s:string) => /^[a-f0-9]{40}$/.test(s.trim()) ? s.trim() : null;
async function read(path:string) {try{return await readFile(path,"utf8");}catch{return "";}}
export async function GET() {
  const current = sha(await read(marker));
  let target = sha(await read(app+"/.git/refs/remotes/origin/main"));
  if (!target) {
    const packed = await read(app+"/.git/packed-refs");
    target = sha(packed.split("\n").find(l=>l.endsWith(" refs/remotes/origin/main"))?.split(" ")[0] || "");
  }
  let updatedAt:string|null = null;
  try {updatedAt=(await stat(marker)).mtime.toISOString();}catch{}
  let state = "unknown";
  try {
    const {stdout} = await exec("/usr/bin/systemctl",["show","rl-sklad-deploy.service","--property=ActiveState,Result"],{timeout:2000,maxBuffer:4096});
    const active = stdout.match(/^ActiveState=(.*)$/m)?.[1];
    const result = stdout.match(/^Result=(.*)$/m)?.[1];
    if (active==="activating" || active==="active") state="building";
    else if (active==="failed" || (result && result!=="success")) state="failed";
    else if (active==="inactive" && result==="success" && current && target) state=current===target?"current":"pending";
  } catch {}
  return Response.json({state,current,target,updatedAt},{headers:{"Cache-Control":"no-store"}});
}
