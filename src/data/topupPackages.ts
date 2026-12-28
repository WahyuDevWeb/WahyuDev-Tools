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
    name: 'Paket VIP Alight Motion',
    tag: 'MINGGUAN',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 10850,
    priceLabel: 'Rp 10.850',
    perks: [
      'Khusus Preset Alight Motion (tidak termasuk Template CapCut)',
      'Buka Ekspor 720p (HD), 1080p (FHD) & 1440p (QHD)',
      'Support 30 – 120 FPS lancar di semua tipe HP',
      'VIP otomatis terhapus saat masa 7 hari habis',
    ],
  },
  {
    id: 'capcut-weekly',
    platform: 'capcut',
    name: 'Paket VIP Template CapCut',
    tag: 'MINGGUAN',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 15850,
    priceLabel: 'Rp 15.850',
    perks: [
      'Khusus Template CapCut (tidak termasuk Preset Alight Motion)',
      'Buka Ekspor 720p (HD), 1080p (FHD) & 1440p (QHD)',
      'Support 30 – 120 FPS lancar di semua tipe HP',
      'VIP otomatis terhapus saat masa 7 hari habis',
    ],
  },
  {
    id: 'combo-weekly',
    platform: 'both',
    name: 'Paket VIP Combo (AM + CapCut)',
    tag: 'COMBO HEMAT',
    durationLabel: '7 Hari Aktif',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 20850,
    priceLabel: 'Rp 20.850',
    highlight: true,
    perks: [
      'Buka 2 Sekaligus: Preset Alight Motion & Template CapCut',
      'Buka Ekspor 720p (HD), 1080p (FHD) & 1440p (QHD) di semua template & preset',
      'Support 30 – 120 FPS lancar di semua tipe HP',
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
