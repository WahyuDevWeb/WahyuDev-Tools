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
    name: 'Paket VIP Mingguan',
    tag: '7 HARI',
    durationLabel: '7 Hari Aktif Real-Time',
    durationDays: 7,
    limitAmount: 7,
    priceIdr: 10850,
    priceLabel: 'Rp 10.850',
    perks: [
      'Buka akses seluruh tools & fitur media WahyuDev Tools selama 7 hari penuh',
      'Bebas pakai Generator, Downloader HD, Stalker, Komiku, AI & Islami',
      'Lencana centang biru terverifikasi aktif selama masa 7 hari',
      'Durasi dihitung real-time & otomatis terhapus saat masa 7 hari habis',
    ],
  },
  {
    id: 'combo-weekly',
    platform: 'both',
    name: 'Paket VIP Permanen',
    tag: 'PERMANEN',
    durationLabel: 'Aktif Selamanya (Tanpa Batas Waktu)',
    durationDays: 0,
    limitAmount: 0,
    priceIdr: 20850,
    priceLabel: 'Rp 20.850',
    highlight: true,
    perks: [
      'Akses penuh selamanya ke seluruh 96 tools & Web Bot tanpa batas waktu',
      'Sekali bayar untuk Generator, Downloader HD, Media, Komiku, AI & Islami',
      'Lencana centang biru permanen di sebelah username akun Anda',
      'Tidak ada hitungan mundur — status VIP aktif selamanya tanpa kadaluarsa',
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
