import { bfsFindKey, safeUrl } from './nexaApi';

export interface ParsedDlItem {
  type: 'image' | 'video' | 'audio' | 'file' | 'link';
  label: string;
  url: string;
  filename?: string;
  direct?: boolean;
  isHls?: boolean;
  sub?: string;
}

export interface RobloxGameCard {
  name: string;
  visits: string;
  updated: string;
  url: string;
}

export interface RobloxInvCard {
  name: string;
  rap: string;
  stock: string;
  originalPrice: string;
  serial?: string;
  url: string;
}

export interface CocClanCard {
  name: string;
  level: string;
  tag: string;
  location: string;
  badge?: string;
  chips: string[];
  rows: Array<[string, string]>;
  gameUrl: string;
}

export interface ParsedGempaCard {
  magnitude: string;
  location: string;
  dateTime: string;
  shakemap?: string;
  mapUrl?: string;
  rows: Array<[string, string]>;
  rawDate: string;
}

export interface ParsedToolCard {
  title?: string;
  sub?: string;
  thumb?: string;
  tags?: string[];
  stats?: Array<[string, string]>;
  text?: string;
  info?: Array<[string, string]>;
  desc?: string;
  descLabel?: string;
  dl?: ParsedDlItem[];
  extraGames?: RobloxGameCard[];
  extraInventory?: RobloxInvCard[];
  totalRap?: string;
  cocClans?: CocClanCard[];
  gempa?: ParsedGempaCard;
}

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const safeName = (s: unknown) =>
  String(s || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'file';

const nfmt = (n: unknown): string => {
  if (n == null || n === '') return '';
  const num = Number(n);
  return Number.isNaN(num) ? String(n) : num.toLocaleString('id-ID');
};

const cfmt = (n: unknown): string => {
  if (n == null || n === '') return '';
  const x = Number(n);
  if (Number.isNaN(x)) return String(n);
  if (x >= 1e9) return `${(x / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (x >= 1e6) return `${(x / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (x >= 1e4) return `${(x / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return nfmt(x);
};

const fdate = (s: unknown): string => {
  if (!s) return '';
  const d = new Date(String(s));
  return Number.isNaN(d.getTime())
    ? String(s)
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const ageOf = (s: unknown): string => {
  if (!s) return '';
  const d = new Date(String(s));
  if (Number.isNaN(d.getTime())) return '';
  let m = (Date.now() - d.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
  if (m < 0) return '';
  const y = Math.floor(m / 12);
  m = Math.floor(m % 12);
  return `${y ? `${y} tahun ` : ''}${m ? `${m} bulan` : ''}`.trim() || '< 1 bulan';
};

const fext = (u: string, def = 'bin'): string => {
  const m = String(u || '')
    .split(/[?#]/)[0]
    .match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toLowerCase() : def;
};

const urlFromAny = (x: unknown): string | null => {
  if (!x) return null;
  if (typeof x === 'string') return safeUrl(x);
  if (typeof x === 'object') {
    const o = rec(x);
    return safeUrl(o.url || o.imageUrl || o.download || o.link || o.src);
  }
  return null;
};

export function extractSlugTitle(u: string): string {
  try {
    const p = new URL(u).pathname.split('/').filter(Boolean).pop() || '';
    const s = decodeURIComponent(p)
      .replace(/^d-\d+$/, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  } catch {
    return '';
  }
}

export function cleanSoundTitle(raw: unknown): string {
  return (
    String(raw || '')
      .replace(/\s*-\s*Sound Button\s*$/i, '')
      .trim() || 'Sound Effect'
  );
}

export function parseStructuredTool(toolId: string, payload: unknown): ParsedToolCard | null {
  const j = rec(payload);

  // Info Gempa
  if (toolId === 'info-gempa') {
    let e = j.earthquake || j.gempa || j.data || j.result || {};
    if (Array.isArray(e)) e = e[0] || {};
    const eo = rec(e);
    if (!Object.keys(eo).length) return null;
    const c = rec(eo.coordinates);
    const mag = eo.magnitude ?? eo.Magnitude ?? eo.mag ?? '-';
    const mapUrl =
      safeUrl(eo.map_url) ||
      (c.latitude != null && c.longitude != null
        ? `https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`
        : undefined);
    const shakemap = safeUrl(eo.shakemap_url || eo.shakemap) || undefined;
    let lok = '';
    if (eo.datetime) {
      const d = new Date(String(eo.datetime));
      if (!Number.isNaN(d.getTime())) {
        lok = d.toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    const coordStr =
      [c.latitude_string, c.longitude_string].filter(Boolean).join(' · ') ||
      (c.latitude != null ? `${c.latitude}, ${c.longitude}` : '');
    const rows = (
      [
        ['Kedalaman', eo.depth],
        ['Koordinat', coordStr],
        ['Potensi', eo.potential],
        ['Dirasakan (MMI)', eo.felt],
        ['Waktu di perangkatmu', lok],
      ] as Array<[string, unknown]>
    )
      .filter((x) => x[1] != null && String(x[1]).trim() !== '')
      .map(([k, v]) => [k, String(v)] as [string, string]);

    return {
      gempa: {
        magnitude: String(mag),
        location: String(eo.location || eo.wilayah || j.title || 'Gempa bumi'),
        dateTime: [eo.date, eo.time].filter(Boolean).join(' · '),
        shakemap,
        mapUrl: mapUrl || undefined,
        rows,
        rawDate: String(eo.date || Date.now()).replace(/\s+/g, '-'),
      },
    };
  }

  // SoundCloud
  if (toolId === 'dl-soundcloud') {
    const d = rec(j.result || j.data);
    const a = rec(d.artist);
    const art = rec(d.artwork);
    const st = rec(d.stats);
    const streamsRaw = Array.isArray(d.streams) && d.streams.length ? d.streams : [d.best_stream];
    const streams = streamsRaw.map(rec).filter((x) => safeUrl(x.url));
    if (!streams.length) return null;
    const name = safeName(d.title || 'soundcloud');
    const cover = safeUrl(art.original || art.large || art.medium || art.small) || undefined;
    const snip = Array.isArray(d.transcodings) && d.transcodings.some((x) => rec(x).snipped);
    const dl: ParsedDlItem[] = streams.map((x) => {
      const kb = (String(x.preset || '').match(/(\d+)k/) || [])[1];
      const ext = /mp4|aac/i.test(String(x.mime_type || '')) ? 'm4a' : 'mp3';
      const isHls = /hls/i.test(String(x.protocol || ''));
      return {
        type: 'audio',
        label: `${ext.toUpperCase()}${kb ? ` · ${kb} kbps` : ''}`,
        sub: snip ? 'Cuplikan saja (lagu berbayar)' : isHls ? 'Stream HLS Audio' : 'Direct Audio',
        url: safeUrl(x.url)!,
        filename: `${name}.${ext}`,
        isHls,
      };
    });
    if (cover) {
      dl.push({ type: 'image', label: 'Cover Sampul', url: cover, filename: `${name}.jpg` });
    }
    return {
      title: String(d.title || 'SoundCloud Track'),
      sub: String(a.username || ''),
      thumb: safeUrl(art.large) || cover,
      stats: [
        ['Diputar', cfmt(st.plays)],
        ['Suka', cfmt(st.likes)],
        ['Repost', cfmt(st.reposts)],
        ['Komentar', cfmt(st.comments)],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      info: [
        ['Durasi', String(d.duration || '')],
        ['Rilis', fdate(d.release_date || d.created_at)],
        ['Genre', String(d.genre || '')],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      dl,
    };
  }

  // Auto Trace
  if (toolId === 'tools-autotrace') {
    const u = safeUrl(j.download || rec(j.result).download || j.url);
    if (!u) return null;
    return {
      title: 'Auto Trace Selesai',
      sub: 'Project Alight Motion (.xml)',
      info: [['Cara pakai', 'Unduh file XML, lalu impor ke aplikasi Alight Motion']],
      dl: [
        {
          type: 'file',
          label: 'File XML Alight Motion',
          url: u,
          filename: `WahyuDev-AutoTrace-${Date.now().toString(36)}.xml`,
        },
      ],
    };
  }

  // Wink HD
  if (toolId === 'tools-wink') {
    const d = rec(j.data);
    const out = safeUrl(j.resultUrl || d.url);
    if (!out) return null;
    return {
      title: 'Wink HD Enhancer',
      info: [
        ['Resolusi', d.width && d.height ? `${d.width}×${d.height}` : ''],
        ['Ukuran', String(d.size || '')],
        ['Mode', String(d.mode || '')],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      dl: [{ type: 'image', label: 'Hasil HD', url: out, filename: `wink-${Date.now()}.png` }],
    };
  }

  // Apple Music
  if (toolId === 'dl-applemusic') {
    const d = rec(j.data);
    const a = rec(d.audio);
    const dl: ParsedDlItem[] = [];
    const prev = safeUrl(d.preview);
    const full = safeUrl(a.url);
    if (prev) dl.push({ type: 'audio', label: 'Preview Audio', url: prev, filename: 'preview.m4a' });
    if (full) {
      dl.push({
        type: 'audio',
        label: `Full MP3 ${a.size || ''}`.trim(),
        url: full,
        filename: String(a.filename || `${safeName(d.title)}.mp3`),
      });
    }
    return {
      title: String(d.title || 'Apple Music'),
      sub: String(d.album || ''),
      thumb: safeUrl(d.thumbnail) || undefined,
      info: [
        ['Album', String(d.album || '')],
        ['Rilis', String(d.published || '')],
        ['Sumber', String(d.source || '')],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      dl,
    };
  }

  // Spotify
  if (toolId === 'dl-spotify') {
    const d = rec(j.data);
    const dl: ParsedDlItem[] = [];
    const prev = safeUrl(d.preview);
    const full = safeUrl(d.url);
    if (prev) dl.push({ type: 'audio', label: 'Preview Audio', url: prev, filename: 'preview.mp3' });
    if (full) {
      dl.push({
        type: 'audio',
        label: 'Full MP3',
        url: full,
        filename: `${safeName(d.title || 'spotify')}.mp3`,
      });
    }
    return {
      title: String(d.title || 'Spotify'),
      sub: String(d.artist || ''),
      thumb: safeUrl(d.thumbnail) || undefined,
      info: [['Durasi', String(d.duration || '')]].filter((x): x is [string, string] => Boolean(x[1])),
      dl,
    };
  }

  // TikTok
  if (toolId === 'dl-tiktok') {
    const links = Array.isArray(j.download_links) ? j.download_links : [];
    if (!links.length) return null;
    const dl: ParsedDlItem[] = links
      .map((x, i) => {
        const o = rec(x);
        const u = safeUrl(o.url);
        if (!u) return null;
        const tStr = String(o.type || `Media ${i + 1}`);
        const isAud = /mp3|audio/i.test(tStr);
        return {
          type: isAud ? 'audio' : 'video',
          label: tStr,
          url: u,
          filename: `tiktok-${i + 1}.${isAud ? 'mp3' : 'mp4'}`,
        } as ParsedDlItem;
      })
      .filter((x): x is ParsedDlItem => Boolean(x));
    return {
      title: String(j.title || 'TikTok Video'),
      thumb: safeUrl(j.thumbnail) || undefined,
      dl,
    };
  }

  // Instagram
  if (toolId === 'dl-ig' || toolId === 'ig-download-all') {
    const r = rec(j.result || j);
    const dl: ParsedDlItem[] = [];
    let v = 0;
    let a = 0;
    let im = 0;
    if (Array.isArray(r.urls)) {
      r.urls.forEach((x) => {
        const s = urlFromAny(x);
        if (!s) return;
        if (/[?&]sf=mp3/i.test(s) || /\.(mp3|m4a)(\?|$)/i.test(s)) {
          a++;
          dl.push({ type: 'audio', label: `Audio ${a}`, url: s, filename: `ig-audio-${a}.mp3` });
        } else if (/\.(jpe?g|png|webp)(\?|$)/i.test(s)) {
          im++;
          dl.push({ type: 'image', label: `Foto ${im}`, url: s, filename: `ig-foto-${im}.jpg` });
        } else {
          v++;
          dl.push({ type: 'video', label: `Video ${v}`, url: s, filename: `ig-video-${v}.mp4` });
        }
      });
    }
    if (!dl.length && j.media && typeof j.media === 'object') {
      const m = rec(j.media);
      (Array.isArray(m.video) ? m.video : []).forEach((x, i) => {
        const o = rec(x);
        const u = safeUrl(o.url);
        if (u) dl.push({ type: 'video', label: `Video ${i + 1}`, url: u, filename: String(o.filename || `ig-video-${i + 1}.mp4`) });
      });
      (Array.isArray(m.image) ? m.image : []).forEach((x, i) => {
        const o = rec(x);
        const u = safeUrl(o.url);
        if (u && !/\/thumb\?/.test(u)) {
          dl.push({ type: 'image', label: `Foto ${i + 1}`, url: u, filename: String(o.filename || `ig-foto-${i + 1}.jpg`) });
        }
      });
      (Array.isArray(m.audio) ? m.audio : []).forEach((x, i) => {
        const o = rec(x);
        const u = safeUrl(o.url);
        if (u) dl.push({ type: 'audio', label: `Audio ${i + 1}`, url: u, filename: String(o.filename || 'ig-audio.mp3') });
      });
    }
    if (!dl.length) return null;
    const x = rec(j.meta);
    return {
      title: x.author ? `@${x.author}` : 'Instagram',
      sub: String(x.caption || r.original_url || ''),
      info: [
        ['Total file', nfmt(r.total_files)],
        ['Likes', nfmt(x.likes)],
        ['Views', nfmt(x.views)],
        ['Durasi', String(x.duration || '')],
      ].filter((r2): r2 is [string, string] => Boolean(r2[1])),
      dl,
    };
  }

  // CapCut
  if (toolId === 'dl-capcut') {
    const r = rec(j.result || j.data || j);
    const dl: ParsedDlItem[] = [];
    const v1 = safeUrl(r.video_url);
    const v2 = safeUrl(r.direct_url);
    const v3 = safeUrl(r.url);
    if (v1) dl.push({ type: 'video', label: 'Video CapCut', url: v1, filename: 'capcut.mp4' });
    if (v2 && v2 !== v1) dl.push({ type: 'video', label: 'Video (Direct)', url: v2, filename: 'capcut-direct.mp4' });
    if (!dl.length && v3) dl.push({ type: 'video', label: 'Video CapCut', url: v3, filename: 'capcut.mp4' });
    if (!dl.length) return null;
    return {
      title: String(r.title || j.caption || 'CapCut').trim(),
      sub: String(r.author_name || j.caption || ''),
      thumb: safeUrl(r.cover_url) || undefined,
      info: [['Author', String(r.author_name || '')]].filter((r2): r2 is [string, string] => Boolean(r2[1])),
      dl,
    };
  }

  // MediaFire
  if (toolId === 'dl-mediafire') {
    const d = rec(j.result || j.data);
    const name = String(d.filename || d.title || d.name || 'file');
    const size = String(d.filesize || d.size || '');
    const dl: ParsedDlItem[] = [];
    const du = safeUrl(d.download_url || d.downloadUrl || d.direct || d.link);
    const pageUrl = safeUrl(d.url);
    if (du) {
      dl.push({
        type: 'file',
        label: name + (size ? ` · ${size}` : ''),
        url: du,
        filename: name,
        direct: true,
      });
    }
    if (pageUrl && pageUrl !== du) {
      dl.push({ type: 'link', label: 'Buka halaman MediaFire', url: pageUrl });
    }
    return {
      title: name,
      sub: [size, d.extension ? String(d.extension).toUpperCase() : ''].filter(Boolean).join(' · '),
      info: [
        ['Nama file', name],
        ['Ukuran', size],
        ['Ekstensi', String(d.extension || '')],
        ['Tipe', String(d.mime || d.mimetype || '')],
        ['Diunggah', String(d.uploaded || d.uploadedAt || d.date || '')],
      ].filter((r2): r2 is [string, string] => Boolean(r2[1])),
      dl,
    };
  }

  // Pinterest
  if (toolId === 'dl-pin') {
    const dRaw = j.result || j.data;
    if (Array.isArray(dRaw)) {
      return {
        title: 'Pinterest',
        dl: dRaw
          .map((x, i) => {
            const o = rec(x);
            const u = safeUrl(o.url);
            return u
              ? ({
                  type: 'image',
                  label: o.width && o.height ? `${o.width}×${o.height}` : `Gambar ${i + 1}`,
                  url: u,
                  filename: `pin-${i + 1}.${fext(u, 'jpg')}`,
                } as ParsedDlItem)
              : null;
          })
          .filter((x): x is ParsedDlItem => Boolean(x)),
      };
    }
    const d = rec(dRaw);
    const p = rec(d.post);
    const us = rec(d.user);
    const c = rec(d.content);
    const dl: ParsedDlItem[] = [];
    const seen = new Set<string>();
    const vids = (Array.isArray(c.videos) ? c.videos : []).map(urlFromAny).filter((x): x is string => Boolean(x));
    const mainVid = safeUrl(d.video_url);
    if (mainVid) vids.unshift(mainVid);
    vids.forEach((s, i) => {
      if (seen.has(s)) return;
      seen.add(s);
      dl.push({ type: 'video', label: `Video ${i + 1}`, url: s, filename: `pin-video-${i + 1}.mp4` });
    });
    const imgs = [...(Array.isArray(c.images) ? c.images : [])];
    const mainImg = safeUrl(d.image_url || d.download_url || d.image);
    if (mainImg && d.type !== 'video') imgs.unshift({ url: mainImg, name: 'orig' });
    imgs.forEach((x) => {
      const s = urlFromAny(x);
      if (!s || seen.has(s)) return;
      seen.add(s);
      const nm = String(rec(x).name || 'img');
      dl.push({
        type: 'image',
        label: nm === 'orig' ? 'Original' : nm,
        url: s,
        filename: `pin-${nm}.${fext(s, 'jpg')}`,
      });
    });
    if (!dl.length) return null;
    const title = p.title && p.title !== '(no title)' ? String(p.title) : 'Pinterest';
    return {
      title,
      thumb: mainImg || urlFromAny((Array.isArray(c.images) ? c.images : [])[0]) || undefined,
      sub: [us.fullName, us.username ? `@${us.username}` : ''].filter(Boolean).join(' · '),
      info: [
        ['Tipe', String(d.type || '')],
        ['Deskripsi', String(p.description || '')],
        ['Likes', nfmt(p.likesCount)],
        ['Komentar', nfmt(p.commentCount)],
        ['Dibuat', String(p.createdAt || '')],
      ].filter((r2): r2 is [string, string] => Boolean(r2[1])),
      dl,
    };
  }

  // AM Preset
  if (toolId === 'tools-ampreset') {
    const a = rec(j.author);
    const v = rec(j.video);
    const presets = Array.isArray(j.presets) ? j.presets : [];
    const dl: ParsedDlItem[] = presets
      .map((p, i) => {
        const po = rec(p);
        const isXml = po.type === 'xml';
        const u = safeUrl(isXml ? po.download || po.url : po.url);
        if (!u) return null;
        return isXml
          ? ({
              type: 'file',
              label: `XML · ${po.commenter || i + 1}`,
              url: u,
              filename: `preset-${i + 1}.xml`,
            } as ParsedDlItem)
          : ({
              type: 'link',
              label: `5MB · ${po.commenter || i + 1}`,
              url: u,
            } as ParsedDlItem);
      })
      .filter((x): x is ParsedDlItem => Boolean(x));
    return {
      title: `@${a.username || 'Preset AM'}`,
      sub: String(v.description || ''),
      thumb: safeUrl(v.cover) || undefined,
      info: [
        ['Total preset', nfmt(j.total)],
        ['Views', nfmt(v.views)],
        ['Likes', nfmt(v.likes)],
        ['Komentar', nfmt(v.comments)],
      ].filter((r2): r2 is [string, string] => Boolean(r2[1])),
      dl,
    };
  }

  // Stalk FF
  if (toolId === 'stalk-ff') {
    const p = rec(j.profile);
    if (!Object.keys(p).length) return null;
    const a = rec(p.assets);
    const d = rec(p.dates);
    const e = rec(p.estimate);
    const r = rec(p.ranks);
    const br = rec(r.br);
    const cs = rec(r.cs);
    const c = p.clan ? rec(p.clan) : null;
    const pt = p.pet ? rec(p.pet) : null;
    const so = rec(p.social);
    const ex = rec(p.externalIcon);
    const cr = rec(p.creditScore);
    const bp = rec(p.booyahPass);
    const bd = rec(a.badge);
    const dl: ParsedDlItem[] = [];
    const addImg = (label: string, x: unknown, n: string) => {
      const u = urlFromAny(x);
      if (u) dl.push({ type: 'image', label, url: u, filename: `${n}.png` });
    };
    const info: Array<[string, string]> = [];
    const sec = (t: string, rows: Array<[string, unknown]>) => {
      const v = rows.filter((x) => x[1] != null && x[1] !== '' && x[1] !== false);
      if (v.length) {
        info.push(['#', t]);
        v.forEach(([k, val]) => info.push([k, String(val)]));
      }
    };
    const cut = (s: unknown) => (s ? String(s).replace(/^[A-Za-z]+_/, '') : '');
    const discord = rec(j.discord);
    const embeds = Array.isArray(discord.embeds) ? discord.embeds : [];
    const fields = Array.isArray(rec(embeds[0]).fields) ? (rec(embeds[0]).fields as Array<Record<string, unknown>>) : [];
    const wk = fields.find((f) => /waktu/i.test(String(f.name || '')));
    const sk = (Array.isArray(p.skills) ? p.skills : [])
      .map((s) => (typeof s === 'object' ? String(rec(s).name || rec(s).id) : String(s)))
      .filter(Boolean)
      .join(', ');

    sec('Akun', [
      ['Nickname', p.nickname],
      ['UID', p.uid],
      ['Level', p.level],
      ['EXP', nfmt(p.exp)],
      ['Server', p.server],
      ['Region', p.region],
      ['Versi rilis', p.releaseVersion],
      ['Season', p.seasonId],
      ['Role', p.role],
      ['Tipe akun', p.accountType],
      ['Status', p.verified ? 'Verified' : 'Tidak Verified'],
      ['Total likes', p.likesText || nfmt(p.likes)],
      ['Prime level', rec(p.prime).level],
      ['Signature', p.signature],
    ]);
    sec('Rank BR', [
      ['Poin', br.pointsText || (br.points != null ? `${br.points} pts` : null)],
      ['Tier', br.tier || '-'],
      ['Rank ID', br.rankId != null ? `${br.rankId} / maks ${br.maxRank}` : null],
    ]);
    sec('Rank CS', [
      ['Tier', cs.tier],
      ['Bintang', cs.star != null ? `★ ${cs.star}` : null],
      ['Poin', cs.points],
      ['Rank ID', cs.rankId != null ? `${cs.rankId} / maks ${cs.maxRank}` : null],
    ]);
    sec('Pass & Skor', [
      ['Booyah Pass', bp.text],
      ['Credit Score', cr.value != null ? cr.value : 'Tidak ada'],
      ['Status Reward', cr.rewardState],
      ['Periode Berakhir', cr.periodEnd],
    ]);
    sec('Clan & Pet', [
      [
        'Clan',
        c ? `${c.name} · Lv.${c.level} · ${c.memberNum}/${c.capacity}` : 'Tidak ada clan',
      ],
      ['ID Captain', c?.captainId],
      ['Pet', pt ? `${pt.name || 'Pet'}${pt.level != null ? ` · Lv.${pt.level}` : ''}` : 'Tidak ada pet'],
    ]);
    sec('Tanggal', [
      ['Akun dibuat', d.createdAtText],
      ['Login terakhir', d.lastLoginAtText],
      ['Umur akun', d.accountAgeText],
      ['Total hari', d.accountAgeDays != null ? `${d.accountAgeDays} hari` : null],
    ]);
    sec('Estimasi Akun', [
      ['Estimasi top up', e.text || (e.idr != null ? `Rp ${nfmt(e.idr)}` : null)],
      ['Diamond', nfmt(e.diamonds)],
      ['USD', e.usd != null ? `$${e.usd}` : null],
      ['MYR', e.myr != null ? `RM ${e.myr}` : null],
    ]);
    sec('Aset & Lainnya', [
      ['Badge dimiliki', bd.count],
      ['Skill', sk || 'Tidak ada'],
      ['Outfit', `${(Array.isArray(a.clothes) ? a.clothes : []).length} item`],
      ['Skin senjata', `${(Array.isArray(a.weaponSkins) ? a.weaponSkins : []).length} item`],
      ['Account ID', so.accountId],
      ['Bahasa', so.language],
      ['External icon', cut(ex.status)],
      ['Waktu pengecekan', wk ? String(wk.value).replace(/`/g, '') : null],
    ]);

    addImg('Avatar', a.avatar, 'avatar');
    addImg('Profil', a.profileAvatar, 'profil');
    addImg('Title', a.title, 'title');
    addImg('Pin', a.pin, 'pin');
    addImg('Banner', a.banner, 'banner');
    addImg('Badge', bd, 'badge');
    addImg('Prime', a.primeImage, 'prime');
    addImg('Verified', a.verifiedBadge, 'verified');
    addImg('Rank BR', a.brRankImage, 'rank-br');
    addImg('Rank CS', a.csRankImage, 'rank-cs');
    addImg('Pet', a.pet, 'pet');
    (Array.isArray(a.clothes) ? a.clothes : []).forEach((x, i) => addImg(`Outfit ${i + 1}`, x, `outfit-${i + 1}`));
    (Array.isArray(a.weaponSkins) ? a.weaponSkins : []).forEach((x, i) =>
      addImg(`Senjata ${i + 1}`, x, `senjata-${i + 1}`)
    );

    const garenaUrl = safeUrl(rec(a.profileAvatar).garenaUrl);
    if (garenaUrl) dl.push({ type: 'link', label: 'Avatar di Garena', url: garenaUrl });

    return {
      title: String(p.nickname || 'Free Fire Player'),
      sub: `UID ${p.uid || '-'}${p.server ? ` · ${p.server}` : ''}`,
      thumb: urlFromAny(a.avatar) || urlFromAny(a.profileAvatar) || undefined,
      tags: [p.verified ? 'Verified' : ''].filter(Boolean),
      stats: [
        ['Level', String(p.level || '-')],
        ['Likes', cfmt(p.likes)],
        ['Rank BR', String(br.tier || '-')],
        ['Rank CS', String(cs.tier || '-')],
      ],
      info,
      dl,
    };
  }

  // Stalk Roblox
  if (toolId === 'stalk-roblox') {
    const d = rec(j.data || j.result);
    if (!Object.keys(d).length) return null;
    const games = [...(Array.isArray(d.games) ? d.games : [])]
      .map(rec)
      .sort((a, b) => Number(b.placeVisits || 0) - Number(a.placeVisits || 0));
    const inv = [...(Array.isArray(d.inventory) ? d.inventory : [])]
      .map(rec)
      .sort((a, b) => Number(b.recentAveragePrice || 0) - Number(a.recentAveragePrice || 0));
    const rap = inv.reduce((s, x) => s + Number(x.recentAveragePrice || 0), 0);
    const visits = games.reduce((s, g) => s + Number(g.placeVisits || 0), 0);

    const dl: ParsedDlItem[] = [];
    const av = safeUrl(d.avatar);
    if (av) dl.push({ type: 'image', label: 'Avatar Roblox', url: av, filename: `roblox-${d.name || 'avatar'}.png` });
    if (d.id) dl.push({ type: 'link', label: 'Buka Profil Roblox', url: `https://www.roblox.com/users/${d.id}/profile` });

    return {
      title: String(d.displayName || d.name || 'Roblox'),
      sub: `@${d.name || ''}${d.id ? ` · ID ${d.id}` : ''}`,
      thumb: av || undefined,
      tags: [d.hasVerifiedBadge ? 'Verified' : '', d.isBanned ? 'Banned' : ''].filter(Boolean),
      stats: [
        ['Teman', cfmt(d.friends)],
        ['Pengikut', cfmt(d.followers)],
        ['Mengikuti', cfmt(d.followings)],
        ['Game', String(games.length)],
        ['Limited', String(inv.length)],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      info: [
        ['Username', String(d.name || '')],
        ['Display Name', String(d.displayName || '')],
        ['User ID', String(d.id || '')],
        ['Akun dibuat', fdate(d.created)],
        ['Umur akun', ageOf(d.created)],
        ['Status', d.isBanned ? 'Banned' : 'Aktif'],
        ['Badge', String((Array.isArray(d.badges) ? d.badges : []).length)],
        ['Total kunjungan game', nfmt(visits)],
        ['Total RAP limited', rap ? `R$ ${nfmt(rap)}` : ''],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      desc: typeof d.description === 'string' ? d.description : '',
      descLabel: 'Deskripsi Profil',
      dl,
      extraGames: games.map((g) => {
        const placeId = rec(g.rootPlace).id;
        return {
          name: String(g.name || 'Game'),
          visits: nfmt(g.placeVisits || 0),
          updated: fdate(g.updated) || '-',
          url: placeId ? `https://www.roblox.com/games/${encodeURIComponent(String(placeId))}` : '',
        };
      }),
      extraInventory: inv.map((x) => ({
        name: String(x.name || 'Limited'),
        rap: nfmt(x.recentAveragePrice || 0),
        stock: nfmt(x.assetStock || '-'),
        originalPrice: nfmt(x.originalPrice || 0),
        serial: x.serialNumber ? `#${x.serialNumber}` : undefined,
        url: x.assetId ? `https://www.roblox.com/catalog/${encodeURIComponent(String(x.assetId))}` : '',
      })),
      totalRap: rap ? `R$ ${nfmt(rap)}` : undefined,
    };
  }

  // Stalk Instagram
  if (toolId === 'stalk-ig') {
    const d = rec(j.data || j.result);
    if (!Object.keys(d).length) return null;
    const u = String(d.username || '');
    const photo = safeUrl(d.photo);
    const dl: ParsedDlItem[] = [];
    if (photo) dl.push({ type: 'image', label: 'Foto Profil IG', url: photo, filename: `ig-${u || 'foto'}.jpg` });
    if (u) dl.push({ type: 'link', label: 'Buka Profil Instagram', url: `https://www.instagram.com/${u}` });
    return {
      title: String(d.name || u || 'Instagram'),
      sub: u ? `@${u}` : '',
      thumb: photo || undefined,
      tags: [d.verified ? 'Verified' : '', d.private ? 'Private' : ''].filter(Boolean),
      stats: [
        ['Postingan', cfmt(d.posts)],
        ['Pengikut', cfmt(d.followers)],
        ['Mengikuti', cfmt(d.following)],
        ['Likes', cfmt(d.likes)],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      info: [
        ['Username', u ? `@${u}` : ''],
        ['Nama', String(d.name || '')],
        ['ID', String(d.id || '')],
        ['Verified', d.verified ? 'Ya' : 'Tidak'],
        ['Akun privat', d.private ? 'Ya' : 'Tidak'],
      ].filter((x): x is [string, string] => Boolean(x[1])),
      desc: typeof d.bio === 'string' ? d.bio : '',
      descLabel: 'Bio',
      dl,
    };
  }

  // Stalk Clash of Clans
  if (toolId === 'stalk-coc') {
    const r = rec(j.result || j.data);
    const nm = (x: unknown) => (x && typeof x === 'object' ? String(rec(x).name || '') : String(x || ''));
    const badgeImg = (x: unknown) => {
      const o = rec(x);
      return safeUrl(o.medium || o.small || o.large) || undefined;
    };
    const TY: Record<string, string> = { open: 'Terbuka', inviteOnly: 'Perlu undangan', closed: 'Tertutup' };
    const WF: Record<string, string> = {
      always: 'Selalu',
      moreThanOncePerWeek: 'Lebih dari sekali seminggu',
      oncePerWeek: 'Sekali seminggu',
      lessThanOncePerWeek: 'Kurang dari sekali seminggu',
      never: 'Tidak pernah',
      any: 'Bebas',
    };
    const RL: Record<string, string> = {
      leader: 'Leader',
      coLeader: 'Co-leader',
      admin: 'Elder',
      member: 'Member',
    };
    const gameLink = (a: string, tag: unknown) =>
      `https://link.clashofclans.com/en?action=${a}&tag=${encodeURIComponent(
        String(tag || '').replace(/^#/, '')
      )}`;

    if (r.player && typeof r.player === 'object') {
      const p = rec(r.player);
      const c = rec(p.clan);
      const hero = (Array.isArray(p.heroes) ? p.heroes : []).filter(Boolean).map(rec);
      const pr = rec(r.progress);
      const pct = (v: unknown) => (v == null ? '' : `${Math.round(Number(v) * 100)}%`);
      const info: Array<[string, string]> = (
        [
          ['Tag', p.tag],
          ['Town Hall', p.townHallLevel],
          ['Builder Hall', p.builderHallLevel],
          ['Liga', nm(p.leagueTier || p.league)],
          ['Liga Builder Base', nm(p.builderBaseLeague)],
          ['Clan', c.name ? `${c.name} (${c.tag}) · Lv.${c.clanLevel}` : 'Tidak ada clan'],
          ['Jabatan', RL[String(p.role || '')] || p.role],
          ['Ikut war', p.warPreference ? (p.warPreference === 'in' ? 'Ya' : 'Tidak') : ''],
          ['Donasi diterima', nfmt(p.donationsReceived)],
          ['Kontribusi capital', nfmt(p.clanCapitalContributions)],
          ['Progres hero', pct(pr.heroPct)],
          ['Progres pasukan', pct(pr.troopPct)],
          ['Progres spell', pct(pr.spellPct)],
        ] as Array<[string, unknown]>
      )
        .filter((x) => x[1] != null && String(x[1]).trim() !== '')
        .map(([k, v]) => [k, String(v)] as [string, string]);

      if (hero.length) {
        info.push(['#', 'Hero']);
        hero.forEach((h) => info.push([String(h.name || 'Hero'), `Lv.${h.level} / ${h.maxLevel}`]));
      }

      return {
        title: String(p.name || 'COC Player'),
        sub: [p.tag, c.name].filter(Boolean).join(' · '),
        thumb: badgeImg(rec(p.leagueTier || p.league).iconUrls) || badgeImg(c.badgeUrls),
        tags: [p.townHallLevel ? `TH ${p.townHallLevel}` : ''].filter(Boolean),
        stats: [
          ['Piala', nfmt(p.trophies)],
          ['Rekor piala', nfmt(p.bestTrophies)],
          ['Bintang war', nfmt(p.warStars)],
          ['Level', String(p.expLevel || '')],
          ['Donasi', nfmt(p.donations)],
        ].filter((x): x is [string, string] => Boolean(x[1])),
        info,
        dl: p.tag ? [{ type: 'link', label: 'Buka Profil di Game', url: gameLink('OpenPlayerProfile', p.tag) }] : [],
      };
    }

    const clRaw = Array.isArray(r.clans) ? r.clans : r.clan ? [r.clan] : [];
    const clans = clRaw.map(rec).filter((x) => x.tag);
    if (!clans.length) return null;

    const cocClans: CocClanCard[] = clans.map((c) => {
      const wr = [
        c.warWins != null ? `${nfmt(c.warWins)} menang` : '',
        c.warLosses != null ? `${nfmt(c.warLosses)} kalah` : '',
        c.warTies != null ? `${nfmt(c.warTies)} seri` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const rows = (
        [
          ['Tag', c.tag],
          ['Lokasi', nm(c.location)],
          ['Tipe', TY[String(c.type || '')] || c.type],
          ['Poin clan', nfmt(c.clanPoints)],
          ['Poin Builder Base', nfmt(c.clanBuilderBasePoints)],
          ['Poin capital', nfmt(c.clanCapitalPoints)],
          ['Liga capital', nm(c.capitalLeague)],
          ['Riwayat war', wr],
          ['Win streak', c.warWinStreak],
          ['Frekuensi war', c.warFrequency === 'unknown' ? '' : WF[String(c.warFrequency || '')] || c.warFrequency],
          ['Log war', c.isWarLogPublic == null ? '' : c.isWarLogPublic ? 'Publik' : 'Privat'],
          ['Syarat piala', nfmt(c.requiredTrophies)],
          ['Bahasa chat', nm(c.chatLanguage)],
          ['Ramah keluarga', c.isFamilyFriendly == null ? '' : c.isFamilyFriendly ? 'Ya' : 'Tidak'],
          ['Label', (Array.isArray(c.labels) ? c.labels : []).map(nm).filter(Boolean).join(', ')],
        ] as Array<[string, unknown]>
      )
        .filter((x) => x[1] != null && String(x[1]).trim() !== '')
        .map(([k, v]) => [k, String(v)] as [string, string]);

      const chips = [
        c.members != null ? `${c.members}/50 anggota` : '',
        nm(c.warLeague) ? `CWL ${nm(c.warLeague)}` : '',
        c.requiredTownhallLevel ? `Min. TH ${c.requiredTownhallLevel}` : '',
        TY[String(c.type || '')] || String(c.type || ''),
      ].filter(Boolean);

      return {
        name: String(c.name || 'Clan'),
        level: String(c.clanLevel ?? '-'),
        tag: String(c.tag || ''),
        location: nm(c.location),
        badge: badgeImg(c.badgeUrls),
        chips,
        rows,
        gameUrl: gameLink('OpenClanProfile', c.tag),
      };
    });

    return {
      title: 'Clash of Clans',
      sub: `${cocClans.length} clan ditemukan`,
      cocClans,
    };
  }

  return null;
}

export function extractSfxDetailAudio(payload: unknown): string | null {
  const j = rec(payload);
  const d = rec(j.data || j.result);
  const raw =
    d.mp3 ||
    d.audio ||
    (typeof d.url === 'string' && /\.(mp3|ogg|wav|m4a)(\?|$)/i.test(d.url) ? d.url : null) ||
    j.mp3 ||
    bfsFindKey(payload, ['mp3', 'audio', 'sound']);
  return urlFromAny(raw);
}
