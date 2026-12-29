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
    id: 'combo-weekly',
    platform: 'both',
    name: 'Vip Permanen',
    tag: 'PERMANEN',
    durationLabel: 'Aktif Selamanya',
    durationDays: 0,
    limitAmount: 0,
    priceIdr: 20850,
    priceLabel: 'Rp 20.850',
    highlight: true,
    perks: [
      'Akses VIP Permanen tanpa masa habis',
      'Akses penuh seluruh 96 tools web langsung dari browser',
      'Centang biru eksklusif di sebelah username',
      'Dukungan prioritas 24/7 via Live Chat & Telegram',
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
