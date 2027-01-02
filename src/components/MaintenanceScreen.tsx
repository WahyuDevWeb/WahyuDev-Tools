import { motion } from 'framer-motion';
import { ExternalLink, Loader2, LogOut, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import { DEVELOPER } from '../data/developer';
import { BrandLogoMark } from './BrandLogoMark';

interface MaintenanceScreenProps {
  checking?: boolean;
  isSignedInUser?: boolean;
  userEmail?: string;
  onRetry: () => void;
  onOpenAdminLogin: () => void;
  onSignOut?: () => void;
}

export function MaintenanceScreen({
  checking = false,
  isSignedInUser = false,
  userEmail,
  onRetry,
  onOpenAdminLogin,
  onSignOut,
}: MaintenanceScreenProps) {
  return (
    <div className="min-h-[100dvh] w-full bg-[#070B14] text-[#E6E9EF] manga-page-bg flex flex-col items-center justify-center px-4 py-10 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_65%_45%_at_50%_18%,rgba(0,119,255,0.16),transparent_72%)]"
      />

      <motion.main
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="relative z-10 w-full max-w-lg manga-panel manga-crop-panel bg-[#0F1522] border-[3px] border-[#25344D] shadow-[8px_8px_0px_#0077FF] p-6 sm:p-8 space-y-6"
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#25344D] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogoMark className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg text-[#E6E9EF] leading-tight truncate">
                WAHYUDEV TOOLS
              </div>
              <div className="font-mono text-[10px] text-[#38BDF8] font-bold">
                PEMBERITAHUAN RESMI
              </div>
            </div>
          </div>
          <div className="w-11 h-11 bg-[#DC2626]/20 border-2 border-[#EF4444] flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5 text-[#FCA5A5]" />
          </div>
        </div>

        {/* Main Notice */}
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#DC2626] text-white border-2 border-[#0A0A0A] font-mono text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>SEDANG MAINTENANCE</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl text-white leading-tight">
            Website Sedang Dalam Pemeliharaan
          </h1>

          <p className="text-xs sm:text-sm text-[#BFD0E6] leading-relaxed font-medium">
            Mohon maaf atas ketidaknyamanannya. Untuk sementara waktu website tidak dapat dibuka karena sedang dilakukan pembaruan dan peningkatan sistem.
          </p>

          <p className="text-xs text-[#8499B8] leading-relaxed">
            Untuk informasi lebih lanjut, jadwal aktif kembali, dan update terbaru silakan gabung ke Saluran WhatsApp resmi di bawah ini.
          </p>
        </div>

        {/* WhatsApp Channel CTA */}
        <div className="space-y-3 pt-1">
          <a
            href={DEVELOPER.whatsappChannel}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full px-5 py-3.5 bg-[#25D366] hover:bg-[#1FB858] text-[#052E16] border-[2.5px] border-[#0A0A0A] shadow-[4px_4px_0px_#03060D] font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-transform active:translate-y-0.5 cursor-pointer text-center"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Gabung Saluran WhatsApp · {DEVELOPER.whatsappChannelName}
            </span>
          </a>

          <button
            type="button"
            disabled={checking}
            onClick={onRetry}
            className="w-full manga-btn-paper px-4 py-2.5 text-xs font-mono font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {checking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
            )}
            <span>{checking ? 'Memeriksa Status...' : 'Cek Status Website'}</span>
          </button>
        </div>

        {/* Owner Access / Signed-in Non-Admin Footer */}
        <div className="border-t-2 border-[#25344D] pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8499B8]">
          {isSignedInUser ? (
            <>
              <span className="truncate max-w-[65%]" title={userEmail}>
                Login: {userEmail || 'User'}
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-white font-bold cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Ganti Akun</span>
                </button>
              )}
            </>
          ) : (
            <>
              <span>Terima kasih sudah menunggu</span>
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white font-bold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Akses Pemilik</span>
              </button>
            </>
          )}
        </div>
      </motion.main>
    </div>
  );
}
