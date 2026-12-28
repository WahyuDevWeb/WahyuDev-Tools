export type VipPackageId =
  | 'am-weekly'
  | 'capcut-weekly'
  | 'combo-weekly'
  | 'plus'
  | 'pro'
  | 'max';

export interface TopUpPackage {
  id: 'am-weekly' | 'capcut-weekly' | 'combo-weekly';
  platform: 'alight-motion' | 'capcut' | 'both';
  name: string;
  tag: string;
  durationLabel: string;
  durationDays: number;
  limitAmount: number;
  priceIdr: number;
  priceLabel: string;
  perks: string[];
  highlight?: boolean;
}

export const TOPUP_PACKAGES: TopUpPackage[] = [
  {
    id: 'am-weekly',
    platform: 'alight-motion',
    name: 'VIP Paket A (Tools & Media)',
    tag: 'MINGGUAN',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 10850,
    priceLabel: 'Rp 10.850',
    perks: [
      'Akses prioritas tools Generator & Media WahyuDev Tools',
      'Proses permintaan lebih cepat tanpa antre',
      'Bantuan prioritas via Live Chat & Telegram',
      'VIP otomatis terhapus saat masa 7 hari habis',
    ],
  },
  {
    id: 'capcut-weekly',
    platform: 'capcut',
    name: 'VIP Paket B (Pro & API)',
    tag: 'MINGGUAN',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 15850,
    priceLabel: 'Rp 15.850',
    perks: [
      'Akses prioritas tools Downloader, Stalker & AI Chat',
      'Bebas akses fitur lanjutan selama masa aktif',
      'Bantuan prioritas via Live Chat & Telegram',
      'VIP otomatis terhapus saat masa 7 hari habis',
    ],
  },
  {
    id: 'combo-weekly',
    platform: 'both',
    name: 'VIP Full Combo WahyuDev Tools',
    tag: 'COMBO HEMAT',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 20850,
    priceLabel: 'Rp 20.850',
    highlight: true,
    perks: [
      'Buka 2 Sekaligus: VIP Paket A & VIP Paket B',
      'Akses penuh seluruh 96 tools web langsung dari browser',
      'Dukungan prioritas 24/7 via Live Chat & Telegram',
      'VIP otomatis terhapus saat masa 7 hari habis',
    ],
  },
];

export const PAYMENT_METHODS = {
  seabank: {
    id: 'seabank',
    bankName: 'SeaBank',
    accountNumber: '901590547224',
    accountHolder: 'Wahyu Ramadhan',
    status: 'active' as const,
  },
  qris: {
    id: 'qris',
    name: 'QRIS Otomatis 24 Jam',
    status: 'maintenance' as const,
  },
};
