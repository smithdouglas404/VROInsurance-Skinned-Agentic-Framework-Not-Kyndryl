import { eq } from 'drizzle-orm';
import { whiteLabelConfigs } from '@shared/schema';
import { db } from './db';
import { getCurrencySymbolForCode } from './storage';

/** Never consult the mutable globally active tenant in a scoped chat. */
export async function getConfigCurrencySymbol(configId: string): Promise<string> {
  if (!configId) throw new Error('Explicit tenant required for currency');
  const [config] = await db.select({ currency: whiteLabelConfigs.currency })
    .from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).limit(1);
  if (!config?.currency) throw new Error('Currency is not configured for this tenant');
  return getCurrencySymbolForCode(config.currency);
}