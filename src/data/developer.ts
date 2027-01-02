import mangaComicCoverCoder from '../assets/images/manga_cover_cyan_v2.jpg';
import mangaCreatorDesk from '../assets/images/manga_desk_cyan_v2.jpg';
import mangaChannelBanner from '../assets/images/manga_banner_cyan_v2.jpg';
import brandLogo from '../assets/images/wahyudev_manga_blue_logo_1798621717034.jpg';

export const ASSETS = {
  mangaComicCoverCoder,
  mangaCreatorDesk,
  mangaChannelBanner,
  brandLogo,
  developerAvatar: 'https://files.catbox.moe/95o9fj.jpg',
};

export const DEVELOPER = {
  name: 'Wahyu Ramadhan',
  role: 'Pembuat & Pengelola WahyuDev Tools',
  location: 'Indonesia',
  bio: 'Membangun satu platform web serba guna yang ringan, cepat, dan siap dipakai setiap hari — mulai dari generator kreatif, downloader HD, bot media, AI, Al-Quran, hingga komik langsung dari browser tanpa ribet.',
  email: 'wahyuramadhandev@gmail.com',
  telegram: 'https://t.me/WahyuDevWeb',
  telegramHandle: '@WahyuDevWeb',
  tiktok: 'https://www.tiktok.com/@wahyudevweb',
  tiktokHandle: '@wahyudevweb',
  youtube: 'https://youtube.com/@wahyudevweb',
  youtubeHandle: '@wahyudevweb',
  github: 'https://github.com/WahyuDevWeb',
  githubHandle: '@WahyuDevWeb',
  whatsappChannel: 'https://whatsapp.com/channel/0029VbA1oKaH5JLrYqM61j2Z',
  whatsappChannelName: '💥💫 WahyuDev-Tools-Vip 💫💥',
};

export const SOCIAL_LINKS = [
  {
    id: 'email',
    label: 'Email',
    value: DEVELOPER.email,
    href: `mailto:${DEVELOPER.email}`,
  },
  {
    id: 'telegram',
    label: 'Telegram',
    value: DEVELOPER.telegramHandle,
    href: DEVELOPER.telegram,
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    value: DEVELOPER.tiktokHandle,
    href: DEVELOPER.tiktok,
  },
  {
    id: 'youtube',
    label: 'YouTube',
    value: DEVELOPER.youtubeHandle,
    href: DEVELOPER.youtube,
  },
  {
    id: 'github',
    label: 'GitHub',
    value: DEVELOPER.githubHandle,
    href: DEVELOPER.github,
  },
] as const;
