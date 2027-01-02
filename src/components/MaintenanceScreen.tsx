import { motion } from 'framer-motion';
import { ExternalLink, LogOut, ShieldCheck, Wrench } from 'lucide-react';
import { DEVELOPER } from '../data/developer';
import { BrandLogoMark } from './BrandLogoMark';

interface MaintenanceScreenProps {
  isSignedInUser?: boolean;
  userEmail?: string;
  onOpenAdminLogin: () => void;
  onSignOut?: () => void;
}

export function MaintenanceScreen({
  isSignedInUser = false,
  userEmail,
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
        className="relative z-10 w-full max-w-lg manga-panel manga-crop-panel bg-[#0F1522] border-[3px] border-[#25344D] shadow-[8px_8px_0px_#0077FF] p-5 sm:p-8 space-y-6"
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2.5 border-b-2 border-[#25344D] pb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogoMark className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
            <div className="min-w-0">
              <div className="font-display text-[13px] min-[380px]:text-[15px] sm:text-lg text-[#E6E9EF] leading-tight whitespace-nowrap">
                WAHYUDEV TOOLS
              </div>
              <div className="font-mono text-[9px] sm:text-[10px] text-[#38BDF8] font-bold">
                PEMBERITAHUAN RESMI
              </div>
            </div>
          </div>
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-[#DC2626]/20 border-2 border-[#EF4444] flex items-center justify-center shrink-0">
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
            Untuk informasi lebih lanjut, jadwal aktif kembali, dan update terbaru silakan cek Saluran WhatsApp resmi di bawah ini.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3 pt-1">
          <a
            href={DEVELOPER.whatsappChannel}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full px-5 py-3.5 bg-[#25D366] hover:bg-[#1FB858] text-[#052E16] border-[2.5px] border-[#0A0A0A] shadow-[4px_4px_0px_#03060D] font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-transform active:translate-y-0.5 cursor-pointer text-center"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Chek Saluran WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="w-full manga-btn-paper px-4 py-3 text-xs sm:text-sm font-mono font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <span>Masuk Akses Pemilik</span>
          </button>
        </div>

        {/* Footer */}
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
            <span className="w-full text-center">
              Halaman otomatis terbuka kembali saat maintenance selesai
            </span>
          )}
        </div>
      </motion.main>
    </div>
  );
}
