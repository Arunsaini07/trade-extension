'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { buildExtensionBundle } from '@/lib/extension/generator';
import type { ExtensionConfig } from '@/lib/trading/types';

interface ExtensionCodeAndInstallProps {
  config: ExtensionConfig;
}

const INSPECTABLE_FILES = [
  'manifest.json',
  'popup.html',
  'popup.js',
  'content.js',
  'background.js',
  'README.txt',
];

export default function ExtensionCodeAndInstall({ config }: ExtensionCodeAndInstallProps) {
  const [selectedFile, setSelectedFile] = useState('manifest.json');
  const [copied, setCopied] = useState(false);

  const bundle = useMemo(() => buildExtensionBundle(config), [config]);
  const code = bundle.textFiles[selectedFile] ?? '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* File Inspector */}
      <section
        id="package-files"
        className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">
              Generated Extension Package Files
            </h2>
            <p className="text-xs text-slate-500">
              Manifest V3 archive · Ready for Chrome, Edge, Brave, and Arc
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : `Copy ${selectedFile}`}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {INSPECTABLE_FILES.map((file) => (
            <button
              key={file}
              type="button"
              onClick={() => setSelectedFile(file)}
              className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedFile === file
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {file}
            </button>
          ))}
        </div>

        <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto max-h-72 leading-relaxed">
          <code>{code}</code>
        </pre>
      </section>

      {/* 3-Step Chrome Install Guide */}
      <section
        id="install-guide"
        className="lg:col-span-5 min-w-0 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
      >
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            Install on Your Browser in 30 Seconds
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Load the unpacked Manifest V3 package once, then pin it to your toolbar for 1-click access on every trade.
          </p>
        </div>

        <ol className="flex flex-col gap-3 text-sm">
          <li className="border border-slate-200 rounded-lg p-3.5">
            <div className="font-semibold text-slate-900">01. Download and Unzip</div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Click <strong>Download Chrome Extension (.zip)</strong> above and extract the folder on your computer. All 8 extension files and PNG icons are packaged automatically.
            </p>
          </li>
          <li className="border border-slate-200 rounded-lg p-3.5">
            <div className="font-semibold text-slate-900">02. Open Extensions &amp; Enable Developer Mode</div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Open <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">chrome://extensions</span> (or <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">edge://extensions</span>) in a new tab and switch on <strong>Developer mode</strong> in the top-right corner.
            </p>
          </li>
          <li className="border border-slate-200 rounded-lg p-3.5">
            <div className="font-semibold text-slate-900">03. Load Unpacked &amp; Pin to Toolbar</div>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Click <strong>Load unpacked</strong>, select the unzipped folder, and pin <strong>DayTrader Desk</strong> from the browser puzzle icon. Click it once on TradingView, Zerodha Kite, Groww, or Yahoo Finance to open your desk.
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
