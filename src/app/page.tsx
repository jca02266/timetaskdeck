"use client";

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const Home = dynamic(() => import('./Home'), { ssr: false });

type LockStatus = 'checking' | 'acquired' | 'occupied' | 'unsupported' | 'error';

export default function Page() {
  const [status, setStatus] = useState<LockStatus>('checking');

  useEffect(() => {
    if (!navigator.locks) {
      setStatus('unsupported');
      return;
    }

    let mounted = true;
    let releaseLock: (() => void) | undefined;

    void navigator.locks.request('timetaskdeck-single-instance', { mode: 'exclusive', ifAvailable: true }, async (lock) => {
      if (!lock) {
        if (mounted) setStatus('occupied');
        return;
      }

      if (mounted) setStatus('acquired');
      await new Promise<void>((resolve) => {
        releaseLock = resolve;
        if (!mounted) resolve();
      });
    }).catch(() => {
      if (mounted) setStatus('error');
    });

    return () => {
      mounted = false;
      releaseLock?.();
    };
  }, []);

  if (status === 'acquired') return <Home />;

  const messages: Record<Exclude<LockStatus, 'acquired'>, string> = {
    checking: '起動状態を確認しています…',
    occupied: 'TimeTaskDeck は別のタブですでに起動しています。データの競合を防ぐため、このタブでは起動しません。',
    unsupported: 'このブラウザーは複数タブでのデータ競合を防ぐロック機能に対応していません。対応ブラウザーで開いてください。',
    error: '起動ロックを取得できませんでした。ページを再読み込みしてください。',
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 px-6 text-slate-200">
      <p role="status" className="max-w-lg text-center text-sm leading-7 text-slate-300">{messages[status]}</p>
    </main>
  );
}
