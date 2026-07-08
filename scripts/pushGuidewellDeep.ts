import { pushProjectsToOpenProject } from '../server/openProjectPush';
async function main() {
  const r = await pushProjectsToOpenProject('5f84dd08-35bf-4aaf-a786-51576e548157','guidewell-portfolio','de5908e8-e2e5-4a3a-9b92-7471b9064a56');
  console.log(JSON.stringify(r, null, 1));
  process.exit(0);
}
main();
