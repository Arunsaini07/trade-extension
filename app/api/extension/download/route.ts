import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { buildExtensionBundle } from '@/lib/extension/generator';
import { generateExtensionIconPng } from '@/lib/extension/png-icon';
import { DEFAULT_EXTENSION_CONFIG } from '@/lib/trading/seed-data';
import type { ExtensionConfig } from '@/lib/trading/types';

function sanitizeConfig(raw: Partial<ExtensionConfig> | null): ExtensionConfig {
  return {
    defaultMarket: raw?.defaultMarket === 'NSE' ? 'NSE' : 'US',
    accountBalance: Math.max(100, Number(raw?.accountBalance) || DEFAULT_EXTENSION_CONFIG.accountBalance),
    riskPerTradePct: Math.max(0.1, Math.min(10, Number(raw?.riskPerTradePct) || DEFAULT_EXTENSION_CONFIG.riskPerTradePct)),
    cashBufferPct: Math.max(0, Math.min(90, Number(raw?.cashBufferPct) || DEFAULT_EXTENSION_CONFIG.cashBufferPct)),
    maxDailyLossPct: Math.max(0.5, Math.min(25, Number(raw?.maxDailyLossPct) || DEFAULT_EXTENSION_CONFIG.maxDailyLossPct)),
    maxTradesPerDay: Math.max(1, Math.min(50, Number(raw?.maxTradesPerDay) || DEFAULT_EXTENSION_CONFIG.maxTradesPerDay)),
    minRiskReward: Math.max(1, Math.min(5, Number(raw?.minRiskReward) || DEFAULT_EXTENSION_CONFIG.minRiskReward)),
    analysisIntervalSec: Math.max(10, Math.min(300, Number(raw?.analysisIntervalSec) || DEFAULT_EXTENSION_CONFIG.analysisIntervalSec)),
    tradingStyle: raw?.tradingStyle || DEFAULT_EXTENSION_CONFIG.tradingStyle,
    weights: raw?.weights || DEFAULT_EXTENSION_CONFIG.weights,
    autoDetectTicker: raw?.autoDetectTicker !== false,
    enableSidePanel: raw?.enableSidePanel !== false,
    enableNotifications: raw?.enableNotifications !== false,
    apiBridgeUrl: typeof raw?.apiBridgeUrl === 'string' ? raw.apiBridgeUrl.slice(0, 200) : '',
  };
}

async function createZipResponse(config: ExtensionConfig) {
  const bundle = buildExtensionBundle(config);
  const zip = new JSZip();

  for (const [filename, content] of Object.entries(bundle.textFiles)) {
    zip.file(filename, content);
  }

  const iconsFolder = zip.folder('icons');
  if (iconsFolder) {
    for (const size of bundle.iconSizes) {
      iconsFolder.file(`icon${size}.png`, generateExtensionIconPng(size));
    }
  }

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  return new NextResponse(Buffer.from(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="day-trader-extension-mv3.zip"',
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET() {
  return createZipResponse(DEFAULT_EXTENSION_CONFIG);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ExtensionConfig>;
    return createZipResponse(sanitizeConfig(body));
  } catch {
    return createZipResponse(DEFAULT_EXTENSION_CONFIG);
  }
}
