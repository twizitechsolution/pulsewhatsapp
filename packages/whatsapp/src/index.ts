import { CloudApiProvider } from './cloud-api';
import { EvolutionProvider } from './evolution';
import type { ProviderAccountConfig, WhatsAppProvider } from './types';

export function createWhatsAppProvider(config: ProviderAccountConfig): WhatsAppProvider {
  if (config.provider === 'evolution') {
    return new EvolutionProvider(config);
  }
  if (config.provider === 'cloud_api') {
    return new CloudApiProvider(config);
  }
  throw new Error(`Unsupported WhatsApp provider: ${String((config as any).provider)}`);
}

export * from './types';
export * from './evolution';
export * from './cloud-api';
