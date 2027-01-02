import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  ExternalLink,
  Github,
  Mail,
  MessageCircle,
  PlaySquare,
  Send,
  Video,
} from 'lucide-react';
import { ASSETS, DEVELOPER, SOCIAL_LINKS } from '../data/developer';
import { TOOL_CATEGORIES } from '../data/toolsCatalog';

function BlueVerifiedBadge({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'w-6 h-6 sm:w-7 sm:h-7' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${dim} shrink-0 inline-block drop-shadow-[1px_1px_0px_#0A0A0A]`}
      aria-label="Akun resmi terverifikasi"
      role="img"
    >
      <circle cx="12" cy="12" r="10.8" fill="#1D9BF0" stroke="#0A0A0A" strokeWidth="1.2" />
      <path
        d="M9.6 16.2L6.1 12.7L7.6 11.2L9.6 13.2L16.4 6.4L17.9 7.9L9.6 16.2Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

interface AboutDeveloperSectionProps {
  totalTemplates?: number;
  totalCategories?: number;
}

export function AboutDeveloperSection({
  totalTemplates = 0,
  totalCategories = TOOL_CATEGORIES.length,
}: AboutDeveloperSectionProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const iconFor = (id: string) => {
    switch (id) {
      case 'email':
        return <Mail className="w-4 h-4" />;
      case 'telegram':
        return <Send className="w-4 h-4" />;
      case 'tiktok':
        return <Video className="w-4 h-4" />;
      case 'github':
        return <Github className="w-4 h-4" />;
      default:
        return <PlaySquare className="w-4 h-4" />;
    }
  };

  const pillars = [
    {
      index: '01',
      title: `${totalTemplates}+ Tools Web Siap Pakai`,
      desc: `Koleksi utilitas dalam ${totalCategories} kategori lengkap — Generator, Downloader, Stalker, AI Chat, Al-Quran Audio, Jadwal Sholat, hingga Komiku Reader.`,
    },
    {
      index: '02',
      title: 'Langsung Jalan di Browser',
      desc: 'Seluruh tools langsung bisa dijalankan dari browser dengan antarmuka responsif dan cepat, tanpa perlu memasang aplikasi tambahan.',
    },
    {
      index: '03',
      title: 'Desain Manga Monokrom',
      desc: 'Seluruh antarmuka memakai panel tinta tegas, screentone klasik, dan tipografi berani yang ringan serta nyaman di ponsel maupun desktop.',
    },
  ];

  return (
    <div className="space-y-10">
      {/* Bold Manga Creator Banner & Overlapping Verified Avatar */}
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="manga-crop-panel border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[8px_8px_0px_#0A0A0A] dark:shadow-[8px_8px_0px_#05070A] bg-[#FFFFFF] dark:bg-[#12151B] overflow-hidden"
      >
        {/* Studio Illustration Banner — Image untouched! */}
        <div className="relative aspect-[16/9] sm:aspect-[21/8] w-full bg-[#0A0A0A] overflow-hidden border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646]">
          {!bannerFailed ? (
            <motion.img
              initial={{ scale: 1.05 }}
              animate={{ scale: 1 }}
              whileHover={{ scale: 1.03 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              src={ASSETS.mangaCreatorDesk}
              alt="Studio kerja Wahyu Ramadhan bergaya ilustrasi Manga"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full screentone-dark" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />
          <div className="absolute top-4 left-4 pointer-events-none">
            <span className="bg-[#0A0A0A]/85 text-[#FAF8F3] px-2.5 py-1 font-mono text-[11px] font-semibold">
              Profil Pembuat · WahyuDev Tools
            </span>
          </div>
        </div>

        {/* Profile Identity Strip with Blue Verified Checkmark */}
        <div className="p-6 sm:p-8 screentone-light bg-[#FAF8F3] dark:bg-[#0B0D10]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5 text-center sm:text-left">
              <motion.div
                initial={{ opacity: 0, scale: 0.86, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 22, delay: 0.08 }}
                whileHover={{ scale: 1.04, rotate: -1.5 }}
                className="-mt-16 sm:-mt-20 w-28 h-28 sm:w-36 sm:h-36 shrink-0 border-[4px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[6px_6px_0px_#0077FF] bg-[#FFFFFF] dark:bg-[#12151B] overflow-hidden relative z-10"
              >
                {!avatarFailed ? (
                  <img
                    src={ASSETS.developerAvatar}
                    alt={DEVELOPER.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#0A0A0A] text-[#FAF8F3] font-display text-3xl sm:text-4xl flex items-center justify-center">
                    WR
                  </div>
                )}
              </motion.div>

              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-4xl text-[#0A0A0A] dark:text-[#E6E9EF] leading-tight">
                  {DEVELOPER.name}
                </h1>
                <div className="flex items-center justify-center sm:justify-start gap-1.5 font-mono text-xs sm:text-sm font-bold text-[#1D9BF0]">
                  <span>{DEVELOPER.telegramHandle}</span>
                  <BlueVerifiedBadge size="sm" />
                </div>
                <p className="text-xs sm:text-sm text-[#35332E] dark:text-[#C2C8D4] font-semibold">
                  {DEVELOPER.role} &amp; Founder WahyuDev Tools · {DEVELOPER.location}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 shrink-0">
              <motion.a
                whileTap={{ scale: 0.95 }}
                href={DEVELOPER.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="manga-btn-crimson px-5 py-2.5 text-xs inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Telegram 24 Jam</span>
                <ArrowUpRight className="w-4 h-4" />
              </motion.a>
              <motion.a
                whileTap={{ scale: 0.95 }}
                href={DEVELOPER.whatsappChannel}
                target="_blank"
                rel="noopener noreferrer"
                title={DEVELOPER.whatsappChannelName}
                aria-label={DEVELOPER.whatsappChannelName}
                className="manga-btn-ink px-4 py-2.5 text-xs inline-flex items-center gap-2 max-w-full"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                <span className="truncate">{DEVELOPER.whatsappChannelName}</span>
              </motion.a>
            </div>
          </div>

          {/* Manga Stats Row */}
          <div className="mt-7 grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.96 }}
              className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] p-3 text-center cursor-default"
            >
              <div className="font-mono text-xl sm:text-2xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF] tabular-nums">
                {totalTemplates}+
              </div>
              <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">TOOLS AKTIF</div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, delay: 0.03 }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.96 }}
              className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0077FF] p-3 text-center cursor-default"
            >
              <div className="font-mono text-xl sm:text-2xl font-bold text-[#0077FF] dark:text-[#38BDF8] tabular-nums">
                24/7
              </div>
              <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">LIVE CHAT</div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 34, delay: 0.06 }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.96 }}
              className="bg-[#FFFFFF] dark:bg-[#12151B] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] p-3 text-center cursor-default"
            >
              <div className="font-mono text-xl sm:text-2xl font-bold text-[#0A0A0A] dark:text-[#E6E9EF] tabular-nums">
                {totalCategories}
              </div>
              <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7]">CHAPTER</div>
            </motion.div>
          </div>
        </div>
      </motion.section>

      {/* Creator Story & 3 Pillars */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 440, damping: 34 }}
          className="lg:col-span-5 manga-panel-ink p-6 sm:p-7 space-y-4"
        >
          <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold text-[#38BDF8]">
            <span>CATATAN PEMBUAT</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-[#FAF8F3] leading-[1.12]">
            Semua kebutuhan web harian dalam satu tempat, langsung jalan tanpa ribet.
          </h2>
          <p className="text-xs sm:text-sm text-[#DCDAD2] leading-[1.7]">
            {DEVELOPER.bio} WahyuDev Tools dirancang agar siapa saja bisa menjalankan puluhan tools praktis mulai dari generator, downloader, stalker, AI chat, Al-Quran audio, hingga baca komik langsung dari browser Anda.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 440, damping: 34, delay: 0.04 }}
          className="lg:col-span-7 manga-panel bg-[#FFFFFF] dark:bg-[#12151B] divide-y-2 divide-[#0A0A0A]"
        >
          {pillars.map((cap) => (
            <div
              key={cap.index}
              className="p-5 sm:p-6 flex items-start gap-4 hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] transition-colors"
            >
              <span className="font-mono text-sm font-bold text-[#0077FF] dark:text-[#38BDF8] tabular-nums shrink-0 pt-0.5">
                {cap.index}.
              </span>
              <div className="space-y-1 min-w-0">
                <h3 className="font-display text-base sm:text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {cap.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8B95A7] leading-relaxed font-medium">
                  {cap.desc}
                </p>
              </div>
            </div>
          ))}
        </motion.div>
      </section>

      {/* Clean Manga Social Contact Cards */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4 border-b-[3px] border-[#0A0A0A] dark:border-[#2E3646] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">Kontak &amp; Kanal Resmi</h2>
            <BlueVerifiedBadge size="sm" />
          </div>
          <span className="font-mono text-xs font-bold text-[#0077FF] dark:text-[#38BDF8]">TERVERIFIKASI</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SOCIAL_LINKS.map((link) => (
            <a
              key={link.id}
              href={link.href}
              target={link.id === 'email' ? undefined : '_blank'}
              rel={link.id === 'email' ? undefined : 'noopener noreferrer'}
              className="manga-card p-4 flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-[#0A0A0A] text-[#FAF8F3] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[2px_2px_0px_#0077FF] flex items-center justify-center shrink-0 group-hover:bg-[#0077FF] transition-colors">
                  {iconFor(link.id)}
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-bold text-[#52504A] dark:text-[#8B95A7] uppercase">
                    {link.label}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#E6E9EF] break-all sm:break-words">
                    {link.value}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0 text-[#0A0A0A] dark:text-[#E6E9EF] group-hover:text-[#38BDF8] dark:group-hover:text-[#38BDF8] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
