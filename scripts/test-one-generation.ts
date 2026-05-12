import { generateProjectFromSeed } from '../server/projectGenerator.js';
import { writeFileSync } from 'fs';

const seed = {
  slug: 'smoke-test',
  theme: 'AI member-care navigator',
  family: 'health-benefits' as const,
  configId: '1e6aa80a-cbe0-4b04-86f6-00b7623d085e',
  companyName: 'WTW',
  divisionId: 'd', divisionName: 'Health & Benefits',
  portfolioId: 'p', portfolioName: 'Customer Experience',
  valueStreamId: 'v', valueStreamName: 'HWC Advisory & Consulting',
  artId: 'a', artName: 'HWC Advisory ART',
  teamId: 't', teamName: 'Health Advisory',
};

const t0 = Date.now();
console.log('start');
generateProjectFromSeed(seed)
  .then((g) => {
    const ms = Date.now() - t0;
    console.log(`SUCCESS in ${ms}ms — name="${g.name}" features=${g.features.length} deps=${g.dependencies.length} risks=${g.risks.length}`);
    writeFileSync('.local/wtw-llm-traces/_smoke.json', JSON.stringify(g, null, 2));
    process.exit(0);
  })
  .catch((e) => {
    console.error('FAIL:', e?.message ?? e);
    if (e?.cause) console.error('CAUSE:', JSON.stringify(e.cause).slice(0, 500));
    if (e?.stack) console.error('STACK:', e.stack.slice(0, 500));
    process.exit(1);
  });
