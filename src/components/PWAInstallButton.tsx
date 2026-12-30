import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'button' | 'menu-item';
  onAfterAction?: () => void;
}

export function PWAInstallButton({
  variant = 'button',
  onAfterAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [apkUrl, setApkUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/app/apk-status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (active && d?.available && typeof d.downloadUrl === 'string') {
          setApkUrl(d.downloadUrl);
        }
      })
      .catch(() => {
        // Ignore if status endpoint unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  // Genuine signed Android APK download (only shown when real .apk exists on server)
  if (apkUrl) {
    if (variant === 'menu-item') {
      return (
        <a
          href={apkUrl}
          download="wahyudev-tools.apk"
          onClick={() => onAfterAction?.()}
          className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4B566C] flex items-center gap-2.5 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8] shrink-0" />
          <div>
            <div>Download APK Android</div>
            <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] font-normal">
              File .apk resmi WahyuDev Tools
            </div>
          </div>
        </a>
      );
    }

    return (
      <motion.a
        href={apkUrl}
        download="wahyudev-tools.apk"
        whileTap={{ scale: 0.96 }}
        onClick={() => onAfterAction?.()}
        className="w-full manga-btn-paper text-xs sm:text-sm py-3 px-5 inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <Download className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
        <span>Download APK Android Resmi</span>
      </motion.a>
    );
  }

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'menu-item') {
      return (
        <button
          type="button"
          onClick={async () => {
            await install();
            onAfterAction?.();
          }}
          className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4B566C] flex items-center gap-2.5 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8] shrink-0" />
          <div>
            <div>Instal Web App (PWA)</div>
            <div className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] font-normal">
              Pasang ke layar utama HP
            </div>
          </div>
        </button>
      );
    }

    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={async () => {
          await install();
          onAfterAction?.();
        }}
        className="w-full manga-btn-paper text-xs sm:text-sm py-3 px-5 inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <Download className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
        <span>Instal Web App WahyuDev Tools</span>
      </motion.button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'menu-item' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="w-full text-left px-3 py-2.5 text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935] border-2 border-transparent hover:border-[#0A0A0A] dark:hover:border-[#4B566C] flex items-center gap-2.5 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8] shrink-0" />
            <span>Pasang Aplikasi (iOS)</span>
          </button>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowIOSGuide(true)}
            className="w-full manga-btn-paper text-xs py-2.5 px-4 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#0077FF] dark:text-[#38BDF8]" />
            <span>Pasang di Layar Utama iPhone</span>
          </motion.button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[100] bg-[#0A0A0A]/80 flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm manga-panel bg-[#FAF8F3] dark:bg-[#0B0D10] p-5 space-y-3 shadow-[8px_8px_0px_#0077FF]"
            >
              <div className="flex items-center justify-between gap-2 border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-2.5">
                <h3 className="font-display text-base text-[#0A0A0A] dark:text-[#E6E9EF]">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-[#0A0A0A] dark:text-[#E6E9EF] hover:text-[#38BDF8] dark:hover:text-[#38BDF8] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-[#35332E] dark:text-[#C2C8D4] space-y-1.5 list-decimal pl-4 leading-relaxed font-medium">
                <li>
                  Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full manga-btn-ink py-2.5 text-xs cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
