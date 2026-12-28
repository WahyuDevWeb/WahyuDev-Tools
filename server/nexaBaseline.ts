// Auto-generated initial NexaDev catalog baseline snapshot (2026-12-28T06:55:26.607Z)
// Do not edit manually; refreshed when NexaDev updates are integrated.
export const BUNDLED_NEXA_BASELINE = {
  "capturedAt": "2026-12-28T06:55:26.607Z",
  "upstream": "https://api.nexadev.my.id",
  "pageHash": "34f22eee1fd6eaa81a78c335a12d515a368804b087cd3bd457c368dfeba07cbe",
  "catalogHash": "67a780bbf183542d393d3389b2ab7a22286f00f9e21ae316292143b5baefa869",
  "categoriesHash": "2c9af69fe72a3efe03b610e112a6638f929c99c0c31c542dfe04d7ab38405524",
  "builtinCount": 73,
  "customCount": 81,
  "totalCount": 154,
  "categories": [
    {
      "key": "AI",
      "label": "AI",
      "icon": "Bot",
      "subs": []
    },
    {
      "key": "Tools",
      "label": "Tools",
      "icon": "Wrench",
      "subs": []
    },
    {
      "key": "Downloader",
      "label": "Downloader",
      "icon": "Download",
      "subs": []
    },
    {
      "key": "Anime",
      "label": "Anime",
      "icon": "Film",
      "subs": [
        "Animekuindo",
        "Animasu",
        "Komiku"
      ]
    },
    {
      "key": "Canvas",
      "label": "Canvas",
      "icon": "Palette",
      "subs": []
    },
    {
      "key": "Random",
      "label": "Random",
      "icon": "Shuffle",
      "subs": []
    },
    {
      "key": "Search",
      "label": "Search",
      "icon": "Search",
      "subs": []
    },
    {
      "key": "Berita",
      "label": "Berita",
      "icon": "Newspaper",
      "subs": []
    },
    {
      "key": "Info",
      "label": "Info",
      "icon": "Info",
      "subs": []
    },
    {
      "key": "Islami",
      "label": "Islami",
      "icon": "Moon",
      "subs": []
    },
    {
      "key": "MLBB",
      "label": "MLBB",
      "icon": "Swords",
      "subs": []
    },
    {
      "key": "Uploader",
      "label": "Uploader",
      "icon": "Upload",
      "subs": []
    }
  ],
  "endpoints": [
    {
      "uid": "builtin:a1",
      "id": "a1",
      "source": "builtin",
      "name": "Animekuindo Search",
      "method": "GET",
      "path": "/anime",
      "desc": "Mencari judul anime subtitle Indonesia melalui database Animekuindo.",
      "folder": "Anime",
      "subfolder": "Animekuindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "search",
          "t": "string",
          "r": 1,
          "d": "Kata kunci judul anime."
        }
      ],
      "ex": "https://apii.nexadev.my.id/anime?search=one+piece",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "cfb7c120b0bccd20aabd95f66be641f715771ea87e6ed5de987cf6fcb1908dbc"
    },
    {
      "uid": "builtin:a2",
      "id": "a2",
      "source": "builtin",
      "name": "Animekuindo Details",
      "method": "GET",
      "path": "/anime",
      "desc": "Dapatkan informasi lengkap, synopsis, genre, dan daftar episode dari Animekuindo.",
      "folder": "Anime",
      "subfolder": "Animekuindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "details",
          "t": "string",
          "r": 1,
          "d": "URL detail anime dari hasil pencarian."
        }
      ],
      "ex": "https://apii.nexadev.my.id/anime?details=https://s2.animekuindo.life/anime/oshi-no-ko-season-3-subtitle-indonesia/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "abcbb5c453892d9f15521ba7e0377daa2418374c83ec284ffb049c1423c96093"
    },
    {
      "uid": "builtin:a3",
      "id": "a3",
      "source": "builtin",
      "name": "Animekuindo Stream",
      "method": "GET",
      "path": "/anime",
      "desc": "Dapatkan link streaming server video untuk episode tertentu.",
      "folder": "Anime",
      "subfolder": "Animekuindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "stream",
          "t": "string",
          "r": 1,
          "d": "URL streaming episode anime."
        }
      ],
      "ex": "https://apii.nexadev.my.id/anime?stream=https://s2.animekuindo.life/oshi-no-ko-season-3-episode-7-subtitle-indonesia/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "cc0ce36f23a9ad95e55c7785865a01c212e3253b336d00f1811a856499b1fb2c"
    },
    {
      "uid": "builtin:a4",
      "id": "a4",
      "source": "builtin",
      "name": "Animekuindo Recent",
      "method": "GET",
      "path": "/anime",
      "desc": "Menampilkan daftar update episode anime subtitle Indonesia terbaru.",
      "folder": "Anime",
      "subfolder": "Animekuindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "recent",
          "t": "number",
          "r": 1,
          "d": "Selalu diisi nilai 1."
        },
        {
          "n": "page",
          "t": "number",
          "r": 1,
          "d": "Nomor halaman pencarian."
        }
      ],
      "ex": "https://apii.nexadev.my.id/anime?recent=1&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "67817f84ada776b2ea426a0ee35416ef5ca4aa00012130b9fe48651e18bdff47"
    },
    {
      "uid": "builtin:a5",
      "id": "a5",
      "source": "builtin",
      "name": "Animekuindo Completed",
      "method": "GET",
      "path": "/anime",
      "desc": "Menampilkan daftar anime tamat terbaru.",
      "folder": "Anime",
      "subfolder": "Animekuindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "completed",
          "t": "number",
          "r": 1,
          "d": "Selalu diisi nilai 1."
        },
        {
          "n": "page",
          "t": "number",
          "r": 1,
          "d": "Nomor halaman."
        }
      ],
      "ex": "https://apii.nexadev.my.id/anime?completed=1&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "06d6d79eb396df320da9e6e98fb73ac040e14a9b8de3afdc5fb9445d5f6f3903"
    },
    {
      "uid": "builtin:ai2",
      "id": "ai2",
      "source": "builtin",
      "name": "Suno AI Music",
      "method": "GET",
      "path": "/api/suno/",
      "desc": "Membuat lagu/musik secara otomatis menggunakan Suno AI berdasarkan prompt, judul, dan style.",
      "folder": "AI",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home.",
      "params": [
        {
          "n": "prompt",
          "t": "string",
          "r": 1,
          "d": "Deskripsi atau lirik lagu."
        },
        {
          "n": "title",
          "t": "string",
          "r": 0,
          "d": "Judul lagu."
        },
        {
          "n": "style",
          "t": "string",
          "r": 0,
          "d": "Genre/gaya musik (contoh: rock, pop, acoustic)."
        },
        {
          "n": "instrument",
          "t": "boolean",
          "r": 0,
          "d": "Set true jika ingin musik tanpa vokal."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/suno/?prompt=karnadia%2C%20patah%20hati%2C%20kenangan%2C%20malam%20sepi&title=sad&style=rock&instrument=true",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "8ac948def66eab6d00c86e7e110a4f7126bcdf332c700d82797d75c2fe4fe10a"
    },
    {
      "uid": "builtin:ai3",
      "id": "ai3",
      "source": "builtin",
      "name": "Suno Task Status",
      "method": "GET",
      "path": "/api/sunotask/",
      "desc": "Cek status dan ambil hasil pembuatan musik dari task ID Suno AI.",
      "folder": "AI",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor.",
      "params": [
        {
          "n": "task_id",
          "t": "string",
          "r": 1,
          "d": "Task ID hasil respon pembuatan musik Suno."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/sunotask/?task_id=YOUR_TASK_ID",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "9c35ab3f43ade1d697b5bb153423ef191c0676fe826dd6be96ae4887c09c0431"
    },
    {
      "uid": "builtin:ai4",
      "id": "ai4",
      "source": "builtin",
      "name": "Text2Music",
      "method": "GET",
      "path": "/api/text2music/",
      "desc": "Mengubah deskripsi teks menjadi musik AI dengan durasi yang disesuaikan.",
      "folder": "AI",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor.",
      "params": [
        {
          "n": "prompt",
          "t": "string",
          "r": 1,
          "d": "Deskripsi teks musik yang ingin dibuat."
        },
        {
          "n": "duration",
          "t": "number",
          "r": 0,
          "d": "Durasi musik dalam detik (default: 60)."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/text2music/?prompt=karnadia%2C%20cinta%20yang%20hilang%2C%20malam%20sepi%2C%20sulit%20melupakan&duration=60",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "02c4717a94e7b192a3a6ff24598b9dde58fe34cb464085c0525fa8b6dee870a5"
    },
    {
      "uid": "builtin:ai5",
      "id": "ai5",
      "source": "builtin",
      "name": "Text2Music Get",
      "method": "GET",
      "path": "/api/text2musicget/",
      "desc": "Mengambil hasil file audio dari task ID proses Text2Music.",
      "folder": "AI",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor.",
      "params": [
        {
          "n": "task_id",
          "t": "string",
          "r": 1,
          "d": "Task ID hasil dari pembuatan Text2Music."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/text2musicget/?task_id=01bf52bb-27e6-4896-bddf-6adca95ddfb5",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "81ce4698b149808a9fd4232a3c82525ae260efd629ca6dcbf48e32052a75dbf8"
    },
    {
      "uid": "builtin:am3",
      "id": "am3",
      "source": "builtin",
      "name": "AM Verif Custom",
      "method": "GET",
      "path": "/am/verif-custom/",
      "desc": "Verifikasi AM Premium dengan orderId kustom.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "email",
          "t": "string",
          "r": 1,
          "d": "Email akun AM."
        },
        {
          "n": "link",
          "t": "string",
          "r": 1,
          "d": "Link verifikasi yang diterima lewat email."
        },
        {
          "n": "orderId",
          "t": "string",
          "r": 1,
          "d": "Order ID kustom (contoh: Caca-Dejavu)."
        }
      ],
      "ex": "https://api.nexadev.my.id/am/verif-custom/?key=&email=&link=&orderId=Caca-Dejavu",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "845cef7644f625d4ea364314c39904ac43b5ab94479e009f123d951d5907fdb7"
    },
    {
      "uid": "builtin:as1",
      "id": "as1",
      "source": "builtin",
      "name": "Animasu Search",
      "method": "GET",
      "path": "/animasu",
      "desc": "Mencari list anime sub-indo melalaui database Animasu.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "search",
          "t": "string",
          "r": 1,
          "d": "Judul anime."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?search=jujutsu+kaisen",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "72d6c4adf58434220711dfa89a2f8adf4f679faf392eccc523f624eeb8ec3749"
    },
    {
      "uid": "builtin:as2",
      "id": "as2",
      "source": "builtin",
      "name": "Animasu Details",
      "method": "GET",
      "path": "/animasu",
      "desc": "Dapatkan info detail genre, skor, episode dan sinopsis anime Animasu.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "details",
          "t": "string",
          "r": 1,
          "d": "URL detail anime."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?details=https://v1.animasu.work/anime/jujutsu-kaisen-subtitle-indo/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "d48a447f5d13f3aecb5804b4b720aa65853d9396384dc7f9d89d4d5ee385401d"
    },
    {
      "uid": "builtin:as3",
      "id": "as3",
      "source": "builtin",
      "name": "Animasu Stream",
      "method": "GET",
      "path": "/animasu",
      "desc": "Ambil link sreaming video Animasu resolusi 360p-720p.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "stream",
          "t": "string",
          "r": 1,
          "d": "URL episode streaming."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?stream=https://v1.animasu.work/nonton-jujutsu-kaisen-tv-episode-10-indo/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ba66010e9ce46791c1a18d8c47c2d3ab7be2723d1271ecb6cd54378d6fefee53"
    },
    {
      "uid": "builtin:as4",
      "id": "as4",
      "source": "builtin",
      "name": "Animasu Ongoing",
      "method": "GET",
      "path": "/animasu",
      "desc": "Lihat anime-anime ongoing yang sedang rilis setiap minggunya.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "ongoing",
          "t": "number",
          "r": 1,
          "d": "Nilai 1."
        },
        {
          "n": "page",
          "t": "number",
          "r": 1,
          "d": "Halaman list."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?ongoing=1&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "cfa5604de0dcec52340b30af0c66652b30cc7ff4207a7c61a91e702a2030abd3"
    },
    {
      "uid": "builtin:as5",
      "id": "as5",
      "source": "builtin",
      "name": "Animasu Completed",
      "method": "GET",
      "path": "/animasu",
      "desc": "Lihat daftar anime yang sudah tamat/selesai tayang dari Animasu.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "completed",
          "t": "number",
          "r": 1,
          "d": "Nilai 1."
        },
        {
          "n": "page",
          "t": "number",
          "r": 1,
          "d": "Nomor halaman."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?completed=1&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "7d6370d231473b0ef36d1a5f4f43a800004f3db9cdc90c804d5e4e3911421c40"
    },
    {
      "uid": "builtin:as6",
      "id": "as6",
      "source": "builtin",
      "name": "Animasu Popular",
      "method": "GET",
      "path": "/animasu",
      "desc": "Lihat daftar anime terpopuler versi Animasu.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "popular",
          "t": "number",
          "r": 1,
          "d": "Nilai 1."
        },
        {
          "n": "page",
          "t": "number",
          "r": 1,
          "d": "Nomor halaman."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?popular=1&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "1422eda723d545b3496c3e3506368e0701be27ea4ac079dfc73d7658ec124ab0"
    },
    {
      "uid": "builtin:as7",
      "id": "as7",
      "source": "builtin",
      "name": "Animasu Schedule",
      "method": "GET",
      "path": "/animasu",
      "desc": "Lihat jadwal tayang mingguan anime dari Animasu.",
      "folder": "Anime",
      "subfolder": "Animasu",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "schedule",
          "t": "number",
          "r": 1,
          "d": "Nilai 1."
        }
      ],
      "ex": "https://api.nexadev.my.id/animasu?schedule=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "9339dc1d2473f91336cf7ab500c4a358086f27a94bb3c739e47c1d1896c560c4"
    },
    {
      "uid": "builtin:cv1",
      "id": "cv1",
      "source": "builtin",
      "name": "Brat Canvas",
      "method": "GET",
      "path": "/api/canvas/brat",
      "desc": "Ubah teks menjadi format stiker/gambar bergaya tren minimalis Brat.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Kata-kata atau kalimat teks."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/canvas/brat?text=halo%20nexa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "6986b0778306b49f9b2b402200ab505d35882ba4e590086c706e5a8108b3a036"
    },
    {
      "uid": "builtin:cv10",
      "id": "cv10",
      "source": "builtin",
      "name": "Fake FF solo",
      "method": "GET",
      "path": "/fakeff",
      "desc": "Mockup profil game Free Fire versi 2 dengan dukungan karakter unicode pada nickname.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "usn",
          "t": "string",
          "r": 1,
          "d": "Nickname/username yang ditampilkan pada profil."
        }
      ],
      "ex": "https://api.nexadev.my.id/fakeff?usn=NexaDev",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ae649f92d87fc7ddb4f7c60942e574d21ab9367dece69f036d864231af8dfc33"
    },
    {
      "uid": "builtin:cv11",
      "id": "cv11",
      "source": "builtin",
      "name": "IQC Dark",
      "method": "GET",
      "path": "/iqc-dark",
      "desc": "Quote card bergaya chat pertanyaan dengan tema gelap (dark mode), lengkap dengan gambar dan waktu.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks pertanyaan/quote."
        },
        {
          "n": "time",
          "t": "string",
          "r": 0,
          "d": "Waktu yang ditampilkan (Format: HH.MM)."
        },
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL gambar pendukung yang ditampilkan pada card."
        }
      ],
      "ex": "https://api.nexadev.my.id/iqc-dark?text=aku+lucu+gak%3F&time=01.27&url=https://clooud.my.id/uploder/uploads/fRkHHO.jpeg",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "c36195f518f3cb57e408d36ae75126652a4dac6c22dbb86f662d3e8eab7d0057"
    },
    {
      "uid": "builtin:cv12",
      "id": "cv12",
      "source": "builtin",
      "name": "Instagram Story Image",
      "method": "GET",
      "path": "/igstory-img",
      "desc": "Mockup tampilan Instagram Story lengkap dengan foto, avatar, dan nama pengguna.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "photo",
          "t": "string",
          "r": 1,
          "d": "URL foto utama story."
        },
        {
          "n": "avatar",
          "t": "string",
          "r": 1,
          "d": "URL foto profil/avatar pengguna."
        },
        {
          "n": "usn",
          "t": "string",
          "r": 1,
          "d": "Username pengguna."
        },
        {
          "n": "name",
          "t": "string",
          "r": 1,
          "d": "Nama tampilan (display name) pengguna."
        }
      ],
      "ex": "https://api.nexadev.my.id/igstory-img?photo=https://clooud.my.id/uploder/uploads/jaoCqc.jpeg&avatar=https://clooud.my.id/uploder/uploads/Mbasnl.jpeg&usn=nexadev&name=Nexa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "d20eaa1f43612e9e126ee32fb95a20eeedfc16ab672bd98dee67f08ca04d51cc"
    },
    {
      "uid": "builtin:cv13",
      "id": "cv13",
      "source": "builtin",
      "name": "Fake Call",
      "method": "GET",
      "path": "/fakecall",
      "desc": "Mockup tampilan layar panggilan masuk (fake incoming call) dengan foto profil dan durasi kustom.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "ppurl",
          "t": "string",
          "r": 1,
          "d": "URL foto profil penelepon."
        },
        {
          "n": "name",
          "t": "string",
          "r": 1,
          "d": "Nama penelepon yang ditampilkan."
        },
        {
          "n": "duration",
          "t": "string",
          "r": 1,
          "d": "Durasi panggilan (Format: MM.SS)."
        }
      ],
      "ex": "https://api.nexadev.my.id/fakecall?ppurl=https://clooud.my.id/uploder/uploads/SggiMA.jpeg&name=NexaDev&duration=19.45",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "7e4005383005d58a8b3ecf7b006b86195c0203dd92fbeb673d30e3d995cf5e25"
    },
    {
      "uid": "builtin:cv14",
      "id": "cv14",
      "source": "builtin",
      "name": "QCWA (Quote Card WhatsApp) + Gambar",
      "method": "GET",
      "path": "/qcwa",
      "desc": "Quote card bergaya chat WhatsApp lengkap dengan lampiran gambar, mendukung mode terang/gelap.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "usn",
          "t": "string",
          "r": 1,
          "d": "Nama kontak pengirim pesan."
        },
        {
          "n": "phone",
          "t": "string",
          "r": 1,
          "d": "Nomor telepon kontak (format internasional)."
        },
        {
          "n": "pp",
          "t": "string",
          "r": 1,
          "d": "URL foto profil kontak."
        },
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks pesan chat."
        },
        {
          "n": "mode",
          "t": "string",
          "r": 0,
          "d": "Tema tampilan: light atau dark (default: light)."
        },
        {
          "n": "tag",
          "t": "string",
          "r": 0,
          "d": "Label/tag tambahan pada gambar."
        },
        {
          "n": "img",
          "t": "string",
          "r": 1,
          "d": "URL gambar lampiran yang disertakan dalam chat."
        }
      ],
      "ex": "https://api.nexadev.my.id/qcwa?usn=raja+iblis&phone=6287876034799&pp=https://clooud.my.id/uploder/uploads/BJLnsy.png&text=btw+ini+my+bini+gw&mode=light&tag=ara-ara&img=https://clooud.my.id/uploder/uploads/MRzOni.jpg",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "1303d3fa2118046ca1b9ac98be21819dd3277b81c4faffcc201771558ae56c6d"
    },
    {
      "uid": "builtin:cv15",
      "id": "cv15",
      "source": "builtin",
      "name": "QCWA (Quote Card WhatsApp)",
      "method": "GET",
      "path": "/qcwa",
      "desc": "Quote card bergaya chat WhatsApp tanpa lampiran gambar, mendukung mode terang/gelap.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "usn",
          "t": "string",
          "r": 1,
          "d": "Nama kontak pengirim pesan."
        },
        {
          "n": "phone",
          "t": "string",
          "r": 1,
          "d": "Nomor telepon kontak (format internasional)."
        },
        {
          "n": "pp",
          "t": "string",
          "r": 1,
          "d": "URL foto profil kontak."
        },
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks pesan chat."
        },
        {
          "n": "mode",
          "t": "string",
          "r": 0,
          "d": "Tema tampilan: light atau dark (default: light)."
        },
        {
          "n": "tag",
          "t": "string",
          "r": 0,
          "d": "Label/tag tambahan pada gambar."
        }
      ],
      "ex": "https://api.nexadev.my.id/qcwa?usn=raja+iblis&phone=6287876034799&pp=https://clooud.my.id/uploder/uploads/BJLnsy.png&text=btw+ini+my+bini+gw&mode=light&tag=ara-ara",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "55c6a87e13502a46bfff22128cd84f8919a762058dbbc7dee5099b6f33a01d8d"
    },
    {
      "uid": "builtin:cv16",
      "id": "cv16",
      "source": "builtin",
      "name": "Drake Meme",
      "method": "GET",
      "path": "/drakmeme",
      "desc": "Buat meme perbandingan klasik Drake dengan dua teks pilihan.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text1",
          "t": "string",
          "r": 1,
          "d": "Teks atas (pilihan yang ditolak)."
        },
        {
          "n": "text2",
          "t": "string",
          "r": 1,
          "d": "Teks bawah (pilihan yang disukai)."
        }
      ],
      "ex": "https://api.nexadev.my.id/drakmeme?text1=baso&text2=mieayam",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "a972557b8825b8a6cc9b95f301af7c2c7febdc51b93d80ada03a3d0c850c8be9"
    },
    {
      "uid": "builtin:cv17",
      "id": "cv17",
      "source": "builtin",
      "name": "Fake FF Squad",
      "method": "GET",
      "path": "/api/fakeff4/",
      "desc": "Mockup Free Fire mode Squad dengan 4 nickname pemain kustom.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "nickname1",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 1."
        },
        {
          "n": "nickname2",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 2."
        },
        {
          "n": "nickname3",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 3."
        },
        {
          "n": "nickname4",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 4."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fakeff4/?nickname1=Satu&nickname2=Dua&nickname3=Tiga&nickname4=Empat",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "81984bd8026b2e80bf82349f19ddc14c60966df8bfa013fcd19851714d29188b"
    },
    {
      "uid": "builtin:cv18",
      "id": "cv18",
      "source": "builtin",
      "name": "Fake FF Quintet",
      "method": "GET",
      "path": "/api/fakeff5/",
      "desc": "Mockup Free Fire mode Quintet dengan 5 nickname pemain kustom.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "nickname1",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 1."
        },
        {
          "n": "nickname2",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 2."
        },
        {
          "n": "nickname3",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 3."
        },
        {
          "n": "nickname4",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 4."
        },
        {
          "n": "nickname5",
          "t": "string",
          "r": 1,
          "d": "Nickname pemain 5."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fakeff5/?nickname1=A&nickname2=B&nickname3=C&nickname4=D&nickname5=E",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "8908f814b67e2e8a4e41a5334cbc4ae100b0ef43076d3a05336bb035649e900a"
    },
    {
      "uid": "builtin:cv19",
      "id": "cv19",
      "source": "builtin",
      "name": "MP4 to ASCII Art",
      "method": "GET",
      "path": "/api/toascli/",
      "desc": "Ubah video MP4 menjadi video ASCII art full color.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "video",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL video MP4 yang ingin diubah ke ASCII art."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/toascli/?url=https://c.termai.cc/v130/lUwyo.mp4",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "c6d1976288cdcffda4014afbae8ae4560fdad3c7ce022caab6909efde30aaff3"
    },
    {
      "uid": "builtin:cv2",
      "id": "cv2",
      "source": "builtin",
      "name": "Bratvid Canvas",
      "method": "GET",
      "path": "/api/canvas/bratvid",
      "desc": "Ubah teks menjadi video klip animasi minimalis berlatar belakang neon hijau Brat.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "video",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks sticker."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/canvas/bratvid?text=halo%20nexa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "aa35d836ea05706277966035a878064e7713c3014360ff1ecc7b5d5f40a2aba6"
    },
    {
      "uid": "builtin:cv20",
      "id": "cv20",
      "source": "builtin",
      "name": "Music Card",
      "method": "GET",
      "path": "/api/musiccard/",
      "desc": "Buat video MP4 kartu music player dari judul lagu dan nama artis.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "video",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "lagu",
          "t": "string",
          "r": 1,
          "d": "Judul lagu."
        },
        {
          "n": "artis",
          "t": "string",
          "r": 1,
          "d": "Nama artis atau penyanyi."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/musiccard/?lagu=amnesia&artis=Al-Ghazali",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "c1d3f8a5bb3f11c3e55f573fffd0cd6ceabcbd39abfca8f0e3821e85130b4617"
    },
    {
      "uid": "builtin:cv21",
      "id": "cv21",
      "source": "builtin",
      "name": "Foto to ASCII Art",
      "method": "GET",
      "path": "/api/pngtoascli/",
      "desc": "Ubah foto menjadi gambar ASCII art.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "binary-png",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL foto yang ingin diubah ke ASCII art."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/pngtoascli/?url=https://clooud.my.id/uploder/uploads/qifebjnteq.jpg",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ad08f3fb6fb4c4cbd91fcd460df9af68727cf396e53e874b1640553024079db3"
    },
    {
      "uid": "builtin:cv22",
      "id": "cv22",
      "source": "builtin",
      "name": "Smeme",
      "method": "GET",
      "path": "/smeme",
      "desc": "Buat meme dari gambar dengan teks atas dan bawah.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL gambar yang ingin dijadikan meme."
        },
        {
          "n": "top",
          "t": "string",
          "r": 1,
          "d": "Teks bagian atas."
        },
        {
          "n": "bottom",
          "t": "string",
          "r": 1,
          "d": "Teks bagian bawah."
        }
      ],
      "ex": "https://api.nexaadev.my.id/smeme?url=https://picsum.photos/id/237/800/600.jpg&top=Halo%20bree&bottom=Ini%20smeme",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "f6618249463490f29a3bc1b2532188083299cb8939aedac7008c19e47c361bd7"
    },
    {
      "uid": "builtin:cv3",
      "id": "cv3",
      "source": "builtin",
      "name": "WMP1 Canvas",
      "method": "GET",
      "path": "/wmp1",
      "desc": "Render teks dalam visualisasi retro bergaya pemutar musik Windows Media Player v1.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Teks lirik, gunakan pembatas \"|\" untuk baris baru."
        }
      ],
      "ex": "https://api.nexadev.my.id/wmp1?text=ngapain+cemburu|kan|cuman+sebatas|teman",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "9caec313f1a403c6e48dd97ba9b3166c7c71856df2399e8bdb6eeed5abd49390"
    },
    {
      "uid": "builtin:cv4",
      "id": "cv4",
      "source": "builtin",
      "name": "WMP2 Canvas",
      "method": "GET",
      "path": "/wmp2",
      "desc": "Render teks visualisasi audio bergaya Windows Media Player v2 retro.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Lirik teks dipisah dengan karakter \"|\"."
        }
      ],
      "ex": "https://api.nexadev.my.id/wmp2?text=ngapain+cemburu|kan|cuman+sebatas|teman",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "d1dc5f2876be92eb5ff1d169a474a02b44824294309eca2ecc25b8391a047282"
    },
    {
      "uid": "builtin:cv5",
      "id": "cv5",
      "source": "builtin",
      "name": "Nokia Canvas",
      "method": "GET",
      "path": "/nokia",
      "desc": "Mockup layar ponsel legendaris Nokia jadul berisikan sms kustom.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi SMS teks yang masuk."
        },
        {
          "n": "from",
          "t": "string",
          "r": 1,
          "d": "Pengirim pesan SMS."
        },
        {
          "n": "date",
          "t": "string",
          "r": 0,
          "d": "Tanggal opsional (Format: DD/MM/YYYY)."
        },
        {
          "n": "time",
          "t": "string",
          "r": 0,
          "d": "Waktu opsional (Format: HH:MM)."
        },
        {
          "n": "title",
          "t": "string",
          "r": 0,
          "d": "Judul header layar."
        }
      ],
      "ex": "https://api.nexadev.my.id/nokia?text=kata-kata+hari+ini&from=nexa&date=08/06/2026&time=12:00&title=nexa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "735f0e46496f2d66fddfe74f18e298adc30b78b2a6e5b8ade59536127d64eef0"
    },
    {
      "uid": "builtin:cv8",
      "id": "cv8",
      "source": "builtin",
      "name": "IQC",
      "method": "GET",
      "path": "/api/canvas/iqc",
      "desc": "Buat quote card seperti iphone.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks quote."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/canvas/iqc?text=hasbunallah+wa+nikmal+wakil",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "8b2c31edefc597d6557213eeb1ca0c237385b6afa14f3d7e1226714ce2bdc55e"
    },
    {
      "uid": "builtin:cv9",
      "id": "cv9",
      "source": "builtin",
      "name": "TTQC (TikTok Quote Card)",
      "method": "GET",
      "path": "/ttqc",
      "desc": "Buat quote card bergaya tangkapan layar komentar/chat TikTok.",
      "folder": "Canvas",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL foto profil pengguna."
        },
        {
          "n": "name",
          "t": "string",
          "r": 1,
          "d": "Nama pengguna yang ditampilkan."
        },
        {
          "n": "text",
          "t": "string",
          "r": 1,
          "d": "Isi teks quote/komentar."
        }
      ],
      "ex": "https://api.nexadev.my.id/ttqc?url=https://clooud.my.id/uploder/uploads/fRkHHO.jpeg&name=NexaDev&text=halo+gua+nexa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "0d0081cc3c2ab34ea34848b942bd1d09181714a9882f38c02a5b16e5850d3ec0"
    },
    {
      "uid": "builtin:dl1",
      "id": "dl1",
      "source": "builtin",
      "name": "AIO Downloader",
      "method": "GET",
      "path": "/api/aio",
      "desc": "Unduh video, audio, atau reels dari TikTok, Instagram, YouTube, Facebook, Twitter, dll.",
      "folder": "Downloader",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL media video/reels dari platform sosial media."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/aio?url=https://vt.tiktok.com/ZS2x9a9d",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "b7e72852eb8f8127c52d37acc5b6242bb4898dc18529b048b4e76fdc823f617c"
    },
    {
      "uid": "builtin:dl2",
      "id": "dl2",
      "source": "builtin",
      "name": "SoundCloud Downloader",
      "method": "GET",
      "path": "/api/soundcloud/",
      "desc": "Unduh trek audio dari tautan SoundCloud.",
      "folder": "Downloader",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL trek atau lagu SoundCloud."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/soundcloud/?url=https://soundcloud.com/jahseh-onfroy/criminal?utm_source=clipboard&utm_medium=text&utm_campaign=social_sharing",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "c8f4922c5dcba8e2153d5d542d4e2abd106d93179bc5da9b4b9e659ba4b16687"
    },
    {
      "uid": "builtin:in1",
      "id": "in1",
      "source": "builtin",
      "name": "Info Gempa BMKG",
      "method": "GET",
      "path": "/tools/infogempa/",
      "desc": "Menampilkan data seismik gempa bumi terbaru berskala di atas 5.0 SR langsung dari BMKG.",
      "folder": "Info",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/tools/infogempa/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "09676bfd39e5be1875edd414d722c55ebe510539cc3207bbf64e6dd8f37019ae"
    },
    {
      "uid": "builtin:in2",
      "id": "in2",
      "source": "builtin",
      "name": "Info Cuaca",
      "method": "GET",
      "path": "/api/cuaca",
      "desc": "Cek informasi perkiraan cuaca kota tertentu secara real-time.",
      "folder": "Info",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 1,
          "d": "Nama kota atau wilayah."
        },
        {
          "n": "index",
          "t": "number",
          "r": 0,
          "d": "Indeks hari/sesi cuaca."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/cuaca?q=bandung&index=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "4ea2e6499dbc475b209a06aadda5013dd201e84259550d27a753a12116165c7b"
    },
    {
      "uid": "builtin:in3",
      "id": "in3",
      "source": "builtin",
      "name": "Metadata Channel",
      "method": "GET",
      "path": "/api/channel/",
      "desc": "Mengambil informasi metadata dan detail dari saluran (channel) WhatsApp.",
      "folder": "Info",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL channel WhatsApp."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/channel/?url=https://whatsapp.com/channel/0029Vb7TkCcD38CStrAMMb3N",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "bb7101d3a77202aecc2e9ee5caac309f7a8a05148cbb2a1ccbcdac046fcb9575"
    },
    {
      "uid": "builtin:is1",
      "id": "is1",
      "source": "builtin",
      "name": "Doa Harian",
      "method": "GET",
      "path": "/api/doa",
      "desc": "Kumpulan doa harian lengkap beserta transliterasi arab, latin, dan terjemahan bahasa Indonesia.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/doa",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "a7c8f2bc9c97914a92ac2da09494ef4a285a1b0f553b7ffc4098af6dd261c566"
    },
    {
      "uid": "builtin:is2",
      "id": "is2",
      "source": "builtin",
      "name": "Jadwal Sholat Docs",
      "method": "GET",
      "path": "/jadwalsholat/docs",
      "desc": "Dokumentasi endpoint, parameter apatch, dan string patch Jadwal Shalat API.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/jadwalsholat/docs",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "f46defdba58506f568fce6a2a8c43fd67ab0cfd56ab8ebfd1152c2ebb82b3842"
    },
    {
      "uid": "builtin:is3",
      "id": "is3",
      "source": "builtin",
      "name": "Jadwal Sholat Provinsi",
      "method": "GET",
      "path": "/jadwalsholat/provinsi",
      "desc": "Ambil daftar seluruh provinsi untuk jadwal shalat.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/jadwalsholat/provinsi",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "a4d2243a97dcb842fb79d0d4350bd889c2525e2a0d5f2e6fb86065df6a7fd6ae"
    },
    {
      "uid": "builtin:is4",
      "id": "is4",
      "source": "builtin",
      "name": "Jadwal Sholat Kab/Kota",
      "method": "GET",
      "path": "/jadwalsholat/kabkota",
      "desc": "Ambil daftar kabupaten/kota berdasarkan provinsi.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "provinsi",
          "t": "string",
          "r": 1,
          "d": "Nama provinsi."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/kabkota?provinsi=Jawa%20Barat",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "b617016f1e6520bea2bb3cfd85169e4dd4ddd1e1a95a1471b4bc5282ea2ec113"
    },
    {
      "uid": "builtin:is5",
      "id": "is5",
      "source": "builtin",
      "name": "Jadwal Sholat Bulanan",
      "method": "GET",
      "path": "/jadwalsholat/jadwal",
      "desc": "Ambil jadwal shalat bulanan berdasarkan provinsi, kabupaten/kota, bulan, dan tahun.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "provinsi",
          "t": "string",
          "r": 1,
          "d": "Nama provinsi."
        },
        {
          "n": "kabkota",
          "t": "string",
          "r": 1,
          "d": "Nama kabupaten/kota."
        },
        {
          "n": "bulan",
          "t": "number",
          "r": 1,
          "d": "Nomor bulan (1-12)."
        },
        {
          "n": "tahun",
          "t": "number",
          "r": 1,
          "d": "Tahun (contoh: 2026)."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/jadwal?provinsi=Jawa%20Barat&kabkota=Kab.%20Kuningan&bulan=12&tahun=2026",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "25f08665d645c1f368c66ea2974964f1975cb131148bcc5bc34e662fc3f807fd"
    },
    {
      "uid": "builtin:is6",
      "id": "is6",
      "source": "builtin",
      "name": "Jadwal Sholat Update Meta",
      "method": "GET",
      "path": "/jadwalsholat/meta",
      "desc": "Mengubah metadata provinsi, kabkota, bulan, tahun, dan bulan_nama pada cache jadwal.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "provinsi",
          "t": "string",
          "r": 0,
          "d": "Nama provinsi."
        },
        {
          "n": "kabkota",
          "t": "string",
          "r": 0,
          "d": "Nama kabupaten/kota."
        },
        {
          "n": "bulan",
          "t": "number",
          "r": 0,
          "d": "Nomor bulan."
        },
        {
          "n": "tahun",
          "t": "number",
          "r": 0,
          "d": "Tahun."
        },
        {
          "n": "bulan_nama",
          "t": "string",
          "r": 0,
          "d": "Nama bulan."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/meta?provinsi=Jawa%20Barat&kabkota=Kab.%20Kuningan&bulan=12&tahun=2026&bulan_nama=Desember",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ce6983661ac431d6618a5f7323f68646fb609a47981464a8e27879f2e56a9d9d"
    },
    {
      "uid": "builtin:is7",
      "id": "is7",
      "source": "builtin",
      "name": "Jadwal Sholat Single Patch",
      "method": "GET",
      "path": "/jadwalsholat/patch",
      "desc": "Patch satu waktu shalat dan/atau metadata wilayah & periode.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "tanggal",
          "t": "string",
          "r": 1,
          "d": "Tanggal format YYYY-MM-DD."
        },
        {
          "n": "waktu",
          "t": "string",
          "r": 1,
          "d": "Waktu shalat (imsak, subuh, terbit, dhuha, dzuhur, ashar, maghrib, isya)."
        },
        {
          "n": "jam",
          "t": "string",
          "r": 1,
          "d": "Jam format HH:MM."
        },
        {
          "n": "bulan_nama",
          "t": "string",
          "r": 0,
          "d": "Nama bulan opsional."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/patch?tanggal=2026-12-04&waktu=maghrib&jam=18:05&bulan_nama=Desember",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "74ace8a34d60ac851c22a71480f24894dde6a6761becaddba272657ab5670c26"
    },
    {
      "uid": "builtin:is8",
      "id": "is8",
      "source": "builtin",
      "name": "Jadwal Sholat Array Patch",
      "method": "GET",
      "path": "/jadwalsholat/apatch",
      "desc": "Patch banyak jadwal sekaligus memakai JSON array pada parameter apatch (atau patch[]).",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "apatch",
          "t": "string",
          "r": 1,
          "d": "JSON array jadwal yang ingin di-patch."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/apatch?apatch=%5B%7B%22tanggal%22%3A%222026-12-04%22%2C%22waktu%22%3A%22maghrib%22%2C%22jam%22%3A%2218%3A05%22%7D%2C%7B%22tanggal%22%3A%222026-12-05%22%2C%22waktu%22%3A%22subuh%22%2C%22jam%22%3A%2204%3A20%22%7D%5D",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "4669fd4ad966e58eb9d571d56ab978488baef93de5207d49d5d09bff870c8ef3"
    },
    {
      "uid": "builtin:is9",
      "id": "is9",
      "source": "builtin",
      "name": "Jadwal Sholat String Patch",
      "method": "GET",
      "path": "/jadwalsholat/spatch",
      "desc": "Patch jadwal memakai format string dipisah titik koma (;) dan pipe (|): YYYY-MM-DD|waktu|HH:MM.",
      "folder": "Islami",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "spatch",
          "t": "string",
          "r": 1,
          "d": "String patch format YYYY-MM-DD|waktu|HH:MM."
        }
      ],
      "ex": "https://api.nexadev.my.id/jadwalsholat/spatch?spatch=2026-12-04%7Cmaghrib%7C18%3A05%3B2026-12-05%7Csubuh%7C04%3A20",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "e38da0a41bc3d33e6e9a100ad54849c76e813a9f4a7bf49016cbef3226801aea"
    },
    {
      "uid": "builtin:km1",
      "id": "km1",
      "source": "builtin",
      "name": "Komiku Home",
      "method": "GET",
      "path": "/komiku/home",
      "desc": "Menampilkan halaman beranda komik/manga dari Komiku.",
      "folder": "Anime",
      "subfolder": "Komiku",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "page",
          "t": "number",
          "r": 0,
          "d": "Nomor halaman (default: 1)."
        }
      ],
      "ex": "https://api.nexadev.my.id/komiku/home?page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "2b64ba4deddcc9059fc7121268678b9b0d96420bbcd1009abc1364337c4b782a"
    },
    {
      "uid": "builtin:km2",
      "id": "km2",
      "source": "builtin",
      "name": "Komiku Latest",
      "method": "GET",
      "path": "/komiku/latest",
      "desc": "Menampilkan daftar update chapter terbaru dari Komiku.",
      "folder": "Anime",
      "subfolder": "Komiku",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "page",
          "t": "number",
          "r": 0,
          "d": "Nomor halaman (default: 1)."
        }
      ],
      "ex": "https://api.nexadev.my.id/komiku/latest?page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "efba06561430810e89803d69bb9ac9969a1677c0725fbe954b605b35d9e36bda"
    },
    {
      "uid": "builtin:km3",
      "id": "km3",
      "source": "builtin",
      "name": "Komiku Details",
      "method": "GET",
      "path": "/komiku/details",
      "desc": "Mengambil detail informasi dan daftar chapter komik berdasarkan slug.",
      "folder": "Anime",
      "subfolder": "Komiku",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "slug",
          "t": "string",
          "r": 1,
          "d": "Slug judul komik."
        }
      ],
      "ex": "https://api.nexadev.my.id/komiku/details?slug=yu-gi-oh-ocg-structures",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "9cd582e6a0aad64711d5558ea4b7c47c0e791251f461a6ce2f8d8d7dce6887d0"
    },
    {
      "uid": "builtin:km4",
      "id": "km4",
      "source": "builtin",
      "name": "Komiku Search",
      "method": "GET",
      "path": "/komiku/search",
      "desc": "Mencari judul komik di Komiku berdasarkan kata kunci.",
      "folder": "Anime",
      "subfolder": "Komiku",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 1,
          "d": "Kata kunci pencarian."
        },
        {
          "n": "page",
          "t": "number",
          "r": 0,
          "d": "Nomor halaman (default: 1)."
        }
      ],
      "ex": "https://api.nexadev.my.id/komiku/search?q=one+piece&page=1",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "21c74dc5864ab63a6f62cca2aac8efeb765d4a5bc68a7813711b370bb2e14958"
    },
    {
      "uid": "builtin:km5",
      "id": "km5",
      "source": "builtin",
      "name": "Komiku Chapter",
      "method": "GET",
      "path": "/komiku/chapter",
      "desc": "Mengambil gambar/halaman chapter komik berdasarkan slug.",
      "folder": "Anime",
      "subfolder": "Komiku",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "slug",
          "t": "string",
          "r": 1,
          "d": "Slug chapter komik."
        }
      ],
      "ex": "https://api.nexadev.my.id/komiku/chapter?slug=...",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "8fb169774f18c09d4dd607c0e1c5d3881c9b2b03a78c9a08ea58632f1f5a76fe"
    },
    {
      "uid": "builtin:ml1",
      "id": "ml1",
      "source": "builtin",
      "name": "Build ML",
      "method": "GET",
      "path": "/api/buildml/",
      "desc": "Mengambil rekomendasi build item, emblem, dan spell hero Mobile Legends.",
      "folder": "MLBB",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "hero",
          "t": "string",
          "r": 1,
          "d": "Nama hero Mobile Legends (contoh: fanny)."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/buildml/?hero=fanny&key=",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ae652df8a27c67c44b50c4485a9df2622d4277fdd7f457ab5b571bc1fd467b66"
    },
    {
      "uid": "builtin:ml2",
      "id": "ml2",
      "source": "builtin",
      "name": "Stalker ML",
      "method": "GET",
      "path": "/api/stalkml/",
      "desc": "Mengecek informasi profil dan nickname akun Mobile Legends berdasarkan User ID dan Zone ID.",
      "folder": "MLBB",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "id",
          "t": "string",
          "r": 1,
          "d": "User ID akun Mobile Legends."
        },
        {
          "n": "zone",
          "t": "string",
          "r": 1,
          "d": "Zone ID / Server ID akun Mobile Legends."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/stalkml/?id=12345678&zone=1234&key=",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "7f37fa993d67172272697c5212adae8f01d71c4eff80cd777a641e2025edaf94"
    },
    {
      "uid": "builtin:nw1",
      "id": "nw1",
      "source": "builtin",
      "name": "FF News Feed",
      "method": "GET",
      "path": "/berita/ffnews/",
      "desc": "Mengambil berita, event, dan update terbaru seputar game Free Fire secara langsung.",
      "folder": "Berita",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/berita/ffnews/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "94e8ca68b95851d9d6de2bd9fcdf129644b928b522820e3d5d074cd80c3a88b6"
    },
    {
      "uid": "builtin:r1",
      "id": "r1",
      "source": "builtin",
      "name": "Random PAP",
      "method": "GET",
      "path": "/api/random/pap",
      "desc": "Mengambil gambar PAP / foto kasual acak estetis dari server.",
      "folder": "Random",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/random/pap",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "9a5967d146021a81858489cee69aca627921230445631cdba815f14a234fe898"
    },
    {
      "uid": "builtin:r2",
      "id": "r2",
      "source": "builtin",
      "name": "Random Anime",
      "method": "GET",
      "path": "/api/random/anime",
      "desc": "Mengambil gambar wallpaper / fanart anime acak kualitas HD.",
      "folder": "Random",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/random/anime",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "33989f0e8c962ab6465f55c5ddc1a21795657b8d38c9fedd1ba95698a959f340"
    },
    {
      "uid": "builtin:src1",
      "id": "src1",
      "source": "builtin",
      "name": "MCPDL Search",
      "method": "GET",
      "path": "/api/mcpdl/",
      "desc": "Mencari add-on, mod, skin, texture, atau map Minecraft PE/Bedrock dari MCPDL.",
      "folder": "Search",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 1,
          "d": "Kata kunci pencarian Minecraft."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/mcpdl/?q=lucky+block",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "7ba1a658e1b53429725919327ddfa97f20383dffadb88d063055ab8b03ffc6e9"
    },
    {
      "uid": "builtin:tl1",
      "id": "tl1",
      "source": "builtin",
      "name": "Remove Background",
      "method": "GET",
      "path": "/tools/remove/",
      "desc": "Hapus background gambar secara otomatis dengan deteksi AI tingkat tinggi.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "binary-png",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL gambar JPG/PNG/WEBP yang ingin dihapus latarnya."
        }
      ],
      "ex": "https://api.nexadev.my.id/tools/remove/?url=https://clooud.my.id/uploder/uploads/iTOxYD.jpg",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "606cd936c12e485c8f45945d20b636c045b2702da086947b4d5015bb7155389e"
    },
    {
      "uid": "builtin:tl10",
      "id": "tl10",
      "source": "builtin",
      "name": "Bypass V2",
      "method": "GET",
      "path": "/api/bypassv2/",
      "desc": "Lewati link pendek atau halaman unlock seperti link2unlock (versi 2).",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL link pendek atau unlock yang ingin di-bypass."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/bypassv2/?url=https://link2unlock.com/18219&key=",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "b6cf5632f33475d2ce6000cbb96ee4a0ce907e66a0c69e48f8ac56055c1ee801"
    },
    {
      "uid": "builtin:tl11",
      "id": "tl11",
      "source": "builtin",
      "name": "MP4 to Foto Live",
      "method": "GET",
      "path": "/api/fotolive/",
      "desc": "Ubah video MP4 menjadi foto live (gambar bergerak).",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL video MP4 yang ingin diubah menjadi foto live."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fotolive/?url=https://c.termai.cc/v111/rlNTnHF.mp4",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "4135c2dca5b3c5d5a0c9e44e50bfcc8cb903376d7449073b5cc4fd868c88419f"
    },
    {
      "uid": "builtin:tl3",
      "id": "tl3",
      "source": "builtin",
      "name": "NGL Spam",
      "method": "GET",
      "path": "/tools/nglspam/",
      "desc": "Kirim pesan bertubi-tubi (spam) ke akun NGL berdasarkan link profil.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "Link URL profil NGL tujuan."
        },
        {
          "n": "pesan",
          "t": "string",
          "r": 1,
          "d": "Isi pesan yang dikirim."
        },
        {
          "n": "jumlah",
          "t": "number",
          "r": 1,
          "d": "Jumlah pesan yang dikirim."
        }
      ],
      "ex": "https://api.nexadev.my.id/tools/nglspam/?url=https://ngl.link/username&pesan=hallo&jumlah=2",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "36a5dca73aa828b191d0acbc31e182459e3880c7bc7aaa81bd9226561d2f7b39"
    },
    {
      "uid": "builtin:tl4",
      "id": "tl4",
      "source": "builtin",
      "name": "HD Gambar",
      "method": "GET",
      "path": "/tools/hd/",
      "desc": "Tingkatkan resolusi dan kualitas gambar secara otomatis menggunakan AI upscaling.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "image",
          "t": "string",
          "r": 1,
          "d": "URL gambar yang ingin ditingkatkan kualitasnya."
        }
      ],
      "ex": "https://api.nexadev.my.id/tools/hd/?image=https://images.unsplash.com/photo-1541963463532-d68292c34b19",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "776e186c681f5d214e368fbc121c14870018a47cccec3d3e0d1b60ff81ace58b"
    },
    {
      "uid": "builtin:tl5",
      "id": "tl5",
      "source": "builtin",
      "name": "Linkvertise Bypass",
      "method": "GET",
      "path": "/api/bypass",
      "desc": "Lewati link pendek otomatis seperti Linkvertise, Safelink, dll.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL link pendek yang ingin di-bypass."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/bypass?url=https://linkvertise.com/519136/resource-pack-hd?o=sharing",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "a3f2f3e47ea3454500ebb323e6185c1a7e4936b1121431b2c5fdcc109a966dc7"
    },
    {
      "uid": "builtin:tl6",
      "id": "tl6",
      "source": "builtin",
      "name": "Cek Prime",
      "method": "GET",
      "path": "/api/cekprime/",
      "desc": "Cek kalkulasi atau status point prime Nexa API.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "points",
          "t": "number",
          "r": 1,
          "d": "Jumlah point yang ingin dicek."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/cekprime/?points=1000",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "da705669ad29c5bdd1b63722ee63124f66ab9cc0619ca4089f0a778ea939f3a2"
    },
    {
      "uid": "builtin:tl7",
      "id": "tl7",
      "source": "builtin",
      "name": "Vote / Polling Channel",
      "method": "GET",
      "path": "/api/vote/",
      "desc": "Kirim vote atau polling otomatis ke saluran/channel berdasarkan link polling dan nomor pilihan yang ditentukan.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "Link URL polling/vote di saluran tujuan."
        },
        {
          "n": "number",
          "t": "string",
          "r": 1,
          "d": "Nomor opsi pilihan polling yang ingin dipilih/dikirim."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/vote/?url=https://contoh.com/polling/123&number=1&key=YOUR_API_KEY",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "ecf5f94fa02eff7e6a63b5081bfa54cf4df2ff3ce095268e0e97bf9c4be02c3d"
    },
    {
      "uid": "builtin:tl8",
      "id": "tl8",
      "source": "builtin",
      "name": "Autotrace",
      "method": "GET",
      "path": "/api/autotrace/",
      "desc": "Ubah gambar raster/logo menjadi vektor secara otomatis.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL gambar atau logo yang ingin di-trace."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/autotrace/?url=https%3A%2F%2Fcontoh.com%2Flogo.png",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "8f9fed7a8027be77103588e350f6423fcbbf48293725c0b7db5e0471eb0e816c"
    },
    {
      "uid": "builtin:tl9",
      "id": "tl9",
      "source": "builtin",
      "name": "PNG to JPG",
      "method": "GET",
      "path": "/api/pngtojpg/",
      "desc": "Konversi gambar format PNG menjadi JPG.",
      "folder": "Tools",
      "subfolder": "",
      "outputType": "image",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 1,
          "d": "URL gambar PNG yang ingin dikonversi ke JPG."
        }
      ],
      "ex": "https://api.nexadev.my.id/api/pngtojpg/?url=https://contoh.com/gambar.png",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "0be1729a476c1854a6bc70ecc12e6b50cdff4fe928dee0d8a15a82ec12561848"
    },
    {
      "uid": "builtin:up1",
      "id": "up1",
      "source": "builtin",
      "name": "File Uploader",
      "method": "POST",
      "path": "/uploder/",
      "desc": "Unggah file multimedia (JPG, PNG, WEBP, MP3, MP4, dll) via form-data. Mengembalikan response JSON dengan data URL file, tipe, ukuran, dan masa kedaluwarsa.",
      "folder": "Uploader",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "",
      "keyDesc": "",
      "params": [
        {
          "n": "files[]",
          "t": "file",
          "r": 1,
          "d": "Berkas biner file unggahan (multipart/form-data)."
        }
      ],
      "ex": "https://clooud.my.id/uploder/",
      "updatedAt": "",
      "createdAt": "",
      "fieldHash": "e1bd5f643a800ad50f6647aad8fd4d30e3a6a26b870e8e16b091d5740651f46a"
    },
    {
      "uid": "custom:custom_1784239677_7529",
      "id": "custom_1784239677_7529",
      "source": "custom",
      "name": "Komik indo search",
      "method": "GET",
      "path": "/komik",
      "desc": "Mencari judul komik subtitle Indonesia melalui database komik indo",
      "folder": "Anime",
      "subfolder": "komikindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "nano machine"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik?q=nano",
      "updatedAt": "2026-11-18T17:32:35+00:00",
      "createdAt": "2026-11-18T17:32:35+00:00",
      "fieldHash": "4d0b7dc2b56b25db8516e9eb8dd29799fb3d6325099860fe96636f402380965c"
    },
    {
      "uid": "custom:custom_1784239874_7804",
      "id": "custom_1784239874_7804",
      "source": "custom",
      "name": "komik indo stream",
      "method": "GET",
      "path": "/komik",
      "desc": "Dapatkan link streaming server gambar untuk episode tertentu",
      "folder": "Anime",
      "subfolder": "komikindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "slug",
          "t": "string",
          "r": 0,
          "d": "the-great-ruler-chapter-304"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik?slug=the-great-ruler-chapter-304",
      "updatedAt": "2026-11-19T12:28:03+00:00",
      "createdAt": "2026-11-19T12:28:03+00:00",
      "fieldHash": "810bd7ce6ff7d985785b37ad6c075767512fccabe26bd5744952b1a8fa33d16f"
    },
    {
      "uid": "custom:custom_1784239968_5596",
      "id": "custom_1784239968_5596",
      "source": "custom",
      "name": "komik indo update",
      "method": "GET",
      "path": "/komik",
      "desc": "dapatkan update komik indo",
      "folder": "Anime",
      "subfolder": "komikindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "page",
          "t": "string",
          "r": 0,
          "d": "1"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik?page=1",
      "updatedAt": "2026-11-19T12:28:15+00:00",
      "createdAt": "2026-11-19T12:28:15+00:00",
      "fieldHash": "31ccc364660ef0a12e95f52336645bb22b8081653fa4a9955f4c1080ef241637"
    },
    {
      "uid": "custom:custom_1784240037_6387",
      "id": "custom_1784240037_6387",
      "source": "custom",
      "name": "komik indo daftar",
      "method": "GET",
      "path": "/komik/daftar",
      "desc": "ambil daftar komik indo",
      "folder": "Anime",
      "subfolder": "komikindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "page",
          "t": "string",
          "r": 0,
          "d": "1"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik/daftar?page=1",
      "updatedAt": "2026-11-18T17:33:29+00:00",
      "createdAt": "2026-11-18T17:33:29+00:00",
      "fieldHash": "d1cd1ad509c7581fbeb65453f401e48144462a992585b5bded90c7d4bba747ff"
    },
    {
      "uid": "custom:custom_1784240149_8544",
      "id": "custom_1784240149_8544",
      "source": "custom",
      "name": "komik indo details",
      "method": "GET",
      "path": "/komik",
      "desc": "Dapatkan info detail genre, skor, episode dan sinopsis komik indo.",
      "folder": "Anime",
      "subfolder": "komik indo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "slug",
          "t": "string",
          "r": 0,
          "d": "the-great-ruler"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik?slug=the-great-ruler",
      "updatedAt": "2026-11-19T12:28:32+00:00",
      "createdAt": "2026-11-19T12:28:32+00:00",
      "fieldHash": "4aea8e1024f31b657a4add9e9efae754d67f7a020efa1106352df7c806166666"
    },
    {
      "uid": "custom:custom_1784240212_3024",
      "id": "custom_1784240212_3024",
      "source": "custom",
      "name": "komik indo page",
      "method": "GET",
      "path": "/komik",
      "desc": "ambil page dari komik indo",
      "folder": "Anime",
      "subfolder": "komikindo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "page",
          "t": "string",
          "r": 0,
          "d": "2"
        }
      ],
      "ex": "https://api.nexadev.my.id/komik?page=2",
      "updatedAt": "2026-11-18T17:34:00+00:00",
      "createdAt": "2026-11-18T17:34:00+00:00",
      "fieldHash": "e9c1f613caba628866ca33e5c86d88ddc3a41b2e94185a009287be6014d161b2"
    },
    {
      "uid": "custom:custom_1784280649_2399",
      "id": "custom_1784280649_2399",
      "source": "custom",
      "name": "Reaction Channel",
      "method": "GET",
      "path": "/api/rch",
      "desc": "gunakan reaction untuk react emoji pada massage channel WhatsApp kalian",
      "folder": "Tools",
      "subfolder": "reaction",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key api.nexadev.my.id/home",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://whatsapp.com/channel/0029Vb7TkCcD38CStrAMMb3N/4550"
        },
        {
          "n": "reaction",
          "t": "string",
          "r": 0,
          "d": "🔥"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/rch?url=&reaction=&key=",
      "updatedAt": "2026-07-17T09:30:49+00:00",
      "createdAt": "2026-07-17T09:30:49+00:00",
      "fieldHash": "d0b1e74d0ac0e92bd334279d32a4a5341fd248fa687907bdf0124f0e7318176c"
    },
    {
      "uid": "custom:custom_1784291589_6194",
      "id": "custom_1784291589_6194",
      "source": "custom",
      "name": "Fake ff duo",
      "method": "GET",
      "path": "/fakeffduo",
      "desc": "buat Fake ff duo mu sekarang 🔥",
      "folder": "Canvas",
      "subfolder": "Fakeffduo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "nickname1",
          "t": "string",
          "r": 0,
          "d": "NexaDev"
        },
        {
          "n": "nickname2",
          "t": "string",
          "r": 0,
          "d": "Xy Pemula"
        }
      ],
      "ex": "https://api.nexadev.my.id/fakeffduo/?nickname1=nexa&nickname2=nexaa",
      "updatedAt": "2026-11-16T18:41:16+00:00",
      "createdAt": "2026-11-16T18:41:16+00:00",
      "fieldHash": "212d74db8076258af99a68ddb5f944f02bea7fbeffb31097999e19310bd2b32f"
    },
    {
      "uid": "custom:custom_1784539626_3839",
      "id": "custom_1784539626_3839",
      "source": "custom",
      "name": "chat Gpt3",
      "method": "GET",
      "path": "/ai/chatgptpro",
      "desc": "Ai Endpoint Chat Gpt3",
      "folder": "AI",
      "subfolder": "",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "apa itu axios"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/chatgptpro/?q=apa%20itu%20axios",
      "updatedAt": "2026-07-20T09:27:06+00:00",
      "createdAt": "2026-07-20T09:27:06+00:00",
      "fieldHash": "5fe14477d9092cb531fa96756755e0fc849e162a500c98240802d35d5d9b1e57"
    },
    {
      "uid": "custom:custom_1784540073_8363",
      "id": "custom_1784540073_8363",
      "source": "custom",
      "name": "chat gpt4",
      "method": "GET",
      "path": "/ai/gpt4",
      "desc": "Endpoint API untuk interaksi tanya-jawab dan pemrosesan teks menggunakan model AI GPT-4.",
      "folder": "AI",
      "subfolder": "gpt4",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "apa itu php"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/gpt4/?q=apa%20itu%20php",
      "updatedAt": "2026-07-20T09:34:33+00:00",
      "createdAt": "2026-07-20T09:34:33+00:00",
      "fieldHash": "8bc25cbe4209ecf4c714f4ad85adc5b191bf3330d722ed2157600728436096c5"
    },
    {
      "uid": "custom:custom_1784541516_2391",
      "id": "custom_1784541516_2391",
      "source": "custom",
      "name": "felo ai",
      "method": "GET",
      "path": "/ai/felo",
      "desc": "Endpoint pencarian cerdas berbasis Felo AI untuk memberikan jawaban terstruktur beserta referensi informasi dari internet.",
      "folder": "AI",
      "subfolder": "felo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "apa itu javascript"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/felo/?q=apa%20itu%20javascript",
      "updatedAt": "2026-07-20T09:58:36+00:00",
      "createdAt": "2026-07-20T09:58:36+00:00",
      "fieldHash": "47ea2546c0f382317d507f5d2864380532a64f0ee939cc3da30c0d09e14dfabb"
    },
    {
      "uid": "custom:custom_1784542772_1778",
      "id": "custom_1784542772_1778",
      "source": "custom",
      "name": "Meta Llama 7.1",
      "method": "GET",
      "path": "/ai/llama",
      "desc": "Endpoint kecerdasan buatan berbasis Llama untuk menjawab pertanyaan, pemrosesan teks, dan tugas percakapan umum.",
      "folder": "AI",
      "subfolder": "Llama",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "apa itu php"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/llama/?q=apa%20itu%20php",
      "updatedAt": "2026-07-20T10:19:32+00:00",
      "createdAt": "2026-07-20T10:19:32+00:00",
      "fieldHash": "7ca59762b53b85b413f0221351cc1bec4f14776fd5a7cb376c312b676979e7f6"
    },
    {
      "uid": "custom:custom_1784547223_8158",
      "id": "custom_1784547223_8158",
      "source": "custom",
      "name": "quote bucin",
      "method": "GET",
      "path": "/api/random/quotebucin",
      "desc": "Endpoint untuk mendapatkan kata-kata romantis/bucin acak dalam format JSON.",
      "folder": "Random",
      "subfolder": "quotebucin",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/random/quotebucin/",
      "updatedAt": "2026-07-20T11:34:41+00:00",
      "createdAt": "2026-07-20T11:34:41+00:00",
      "fieldHash": "2fd31b43588ce61064ed395bc42bf5fefe5ade7ca19e01bcd957fa22467019a5"
    },
    {
      "uid": "custom:custom_1784547842_6557",
      "id": "custom_1784547842_6557",
      "source": "custom",
      "name": "deepsek ai",
      "method": "GET",
      "path": "/ai/deepsek",
      "desc": "AI berbasis DeepSeek dengan reasoning mendalam. Selalu menampilkan proses berpikir (think) dan jawaban akhir.",
      "folder": "AI",
      "subfolder": "deepsek",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 0,
          "d": "apa itu node.js"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/deepsek/?text=apa+nodejs",
      "updatedAt": "2026-07-20T11:44:02+00:00",
      "createdAt": "2026-07-20T11:44:02+00:00",
      "fieldHash": "dafe947a92a159d3aacd37172eec21427e84fd9d5ed702926958bb457f98b074"
    },
    {
      "uid": "custom:custom_1784548512_7396",
      "id": "custom_1784548512_7396",
      "source": "custom",
      "name": "yt search",
      "method": "GET",
      "path": "/tools/ytsearch",
      "desc": "YouTube Search",
      "folder": "Search",
      "subfolder": "ytsearch",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "karna kamu"
        }
      ],
      "ex": "https://api.nexadev.my.id/tools/ytsearch/?q=karna+kamu",
      "updatedAt": "2026-08-15T00:48:24+00:00",
      "createdAt": "2026-08-15T00:48:24+00:00",
      "fieldHash": "c7f6f004aabab6bbfde43de459e52927bc0901df09ce82de53e1a5307fcf6870"
    },
    {
      "uid": "custom:custom_1784549869_3234",
      "id": "custom_1784549869_3234",
      "source": "custom",
      "name": "spotify play",
      "method": "GET",
      "path": "/api/spotifyplay",
      "desc": "Endpoint pencarian dan pemutar lagu Spotify untuk mengunduh audio serta mengambil metadata musik secara instan.",
      "folder": "Downloader",
      "subfolder": "spotifyplay",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "karna kamu"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/spotifyplay/?q=karna+kamu",
      "updatedAt": "2026-07-20T12:17:49+00:00",
      "createdAt": "2026-07-20T12:17:49+00:00",
      "fieldHash": "ad42d2af13af7924f687ab4eabf92ee223a93a7ccc8e30ae1a4edf1a2a3652f2"
    },
    {
      "uid": "custom:custom_1784550694_2828",
      "id": "custom_1784550694_2828",
      "source": "custom",
      "name": "yt play",
      "method": "GET",
      "path": "/api/ytplay",
      "desc": "Endpoint pencarian dan pemutar media YouTube untuk mengunduh audio serta mengambil metadata secara instan.",
      "folder": "Downloader",
      "subfolder": "ytplay",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "cocomelon"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ytplay/?q=alone",
      "updatedAt": "2026-09-08T01:54:17+00:00",
      "createdAt": "2026-09-08T01:54:17+00:00",
      "fieldHash": "bd0877e509187206f451abc8c8450f324dad5aea8de6faad8244b1c4f371d720"
    },
    {
      "uid": "custom:custom_1784551346_6446",
      "id": "custom_1784551346_6446",
      "source": "custom",
      "name": "apple music",
      "method": "GET",
      "path": "/api/applemusic",
      "desc": "Endpoint pengunduh lagu Apple Music untuk mengunduh audio MP3 dan mengambil metadata lagu secara instan.",
      "folder": "Downloader",
      "subfolder": "apple music",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://music.apple.com/us/song/unholy-confessions/898356745"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/applemusic/?url=https://music.apple.com/us/song/unholy-confessions/898356745",
      "updatedAt": "2026-07-20T12:42:26+00:00",
      "createdAt": "2026-07-20T12:42:26+00:00",
      "fieldHash": "e2e6c5bcf00173fcc09f46bbc65c7af97a981c79d75024d25572bc165d98e232"
    },
    {
      "uid": "custom:custom_1784576901_1889",
      "id": "custom_1784576901_1889",
      "source": "custom",
      "name": "Instagram download  (All post types)",
      "method": "GET",
      "path": "/api/ig",
      "desc": "Endpoint pengunduh konten Instagram untuk mengunduh foto, video, Reels, atau Carousel secara instan.",
      "folder": "Downloader",
      "subfolder": "Instagram",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://www.instagram.com/reel/Da_eH4pva9C/?igsh=MWpzNXdhbjE1cjZmOA=="
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ig/?url=https://www.instagram.com/reel/Da_eH4pva9C/?igsh=MWpzNXdhbjE1cjZmOA==",
      "updatedAt": "2026-07-20T19:48:21+00:00",
      "createdAt": "2026-07-20T19:48:21+00:00",
      "fieldHash": "30cb2df509acff196e171ba29f855f1f6cfdf3e8a7db6f4226983d267b510456"
    },
    {
      "uid": "custom:custom_1784577180_6296",
      "id": "custom_1784577180_6296",
      "source": "custom",
      "name": "Facebook downloader",
      "method": "GET",
      "path": "/api/fb",
      "desc": "Endpoint pengunduh video Facebook untuk mengunduh video publik dalam kualitas SD/HD secara instan.",
      "folder": "Downloader",
      "subfolder": "Facebook",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://api.nexadev.my.id/api/fb/?url=https://www.facebook.com/share/r/176Gd2Y3F5/"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fb/?url=https://www.facebook.com/share/r/176Gd2Y3F5/",
      "updatedAt": "2026-07-20T19:53:00+00:00",
      "createdAt": "2026-07-20T19:53:00+00:00",
      "fieldHash": "bd5f3a9c5ef8d6b3853f066daaaefaf2ed15f22a243ddf26d4aceeae85d0ad53"
    },
    {
      "uid": "custom:custom_1784577622_9870",
      "id": "custom_1784577622_9870",
      "source": "custom",
      "name": "capcut downloader",
      "method": "GET",
      "path": "/api/capcut",
      "desc": "Endpoint pengunduh video dan template CapCut tanpa watermark secara instan.",
      "folder": "Downloader",
      "subfolder": "capcut",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://www.capcut.com/tv2/ZSXXSAX2q/"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/capcut/?url=https://www.capcut.com/tv2/ZSXXSAX2q/",
      "updatedAt": "2026-07-20T20:00:22+00:00",
      "createdAt": "2026-07-20T20:00:22+00:00",
      "fieldHash": "9c4f48826991f1325afe5bf45753e514fc454585b7bcb7a8b20483c97729e176"
    },
    {
      "uid": "custom:custom_1784578651_4610",
      "id": "custom_1784578651_4610",
      "source": "custom",
      "name": "snaptik",
      "method": "GET",
      "path": "/api/snaptik/",
      "desc": "Endpoint pengunduh video TikTok tanpa watermark untuk mengunduh media dan audio secara instan.",
      "folder": "Downloader",
      "subfolder": "snaptik",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url link vidio tiktok"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/snaptik/?url=https://vt.tiktok.com/ZSXXAnbkc/",
      "updatedAt": "2026-07-20T20:19:36+00:00",
      "createdAt": "2026-07-20T20:19:36+00:00",
      "fieldHash": "48681459c5ba226434d51d784f437593deae6836f92e111df6661043df69f3df"
    },
    {
      "uid": "custom:custom_1784579293_2423",
      "id": "custom_1784579293_2423",
      "source": "custom",
      "name": "AL-Quran",
      "method": "GET",
      "path": "/api/quran/",
      "desc": "Endpoint pencarian ayat Al-Qur'an untuk mengambil teks Arab, latin, dan terjemahan berdasarkan nomor surah dan ayat.",
      "folder": "Islami",
      "subfolder": "quran",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "surah",
          "t": "string",
          "r": 0,
          "d": "2"
        },
        {
          "n": "ayat",
          "t": "string",
          "r": 0,
          "d": "1"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/quran/?surah=1&ayat=1",
      "updatedAt": "2026-11-10T15:46:44+00:00",
      "createdAt": "2026-11-10T15:46:44+00:00",
      "fieldHash": "050db8bc9feb3425528ea2b4d4223d4ccbbd4cfd77c7c13719f49613be1f671e"
    },
    {
      "uid": "custom:custom_1784580105_8861",
      "id": "custom_1784580105_8861",
      "source": "custom",
      "name": "AM Premium - Send",
      "method": "GET",
      "path": "/am/send/",
      "desc": "Kirim permintaan verifikasi/aktivasi akun Amazon Prime ke alamat email tujuan",
      "folder": "Tools",
      "subfolder": "amsend",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [
        {
          "n": "email",
          "t": "string",
          "r": 0,
          "d": "isi dengan email kamu"
        }
      ],
      "ex": "https://api.nexadev.my.id/am/send/?email=&key=YOUR_KEY",
      "updatedAt": "2026-07-20T20:41:45+00:00",
      "createdAt": "2026-07-20T20:41:45+00:00",
      "fieldHash": "529220621bc36dd12a75af442f4552086601093a65c5df91100cdc338c1b8b97"
    },
    {
      "uid": "custom:custom_1784580225_1833",
      "id": "custom_1784580225_1833",
      "source": "custom",
      "name": "AM Premium - Verif",
      "method": "GET",
      "path": "/am/verif/",
      "desc": "Verifikasi akun menggunakan link/kode konfirmasi yang diterima melalui email.",
      "folder": "Tools",
      "subfolder": "amverif",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [
        {
          "n": "email",
          "t": "string",
          "r": 0,
          "d": ""
        },
        {
          "n": "link",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/am/verif/?email=user@email.com&link=https://alight-creative.firebaseapp.com/__/auth/links?link=https://alightcreative.com/auth_action/?apiKey%3DAIzaSyDrZ9jr_Y16lt&key=YOUR_KEY",
      "updatedAt": "2026-07-20T20:47:00+00:00",
      "createdAt": "2026-07-20T20:47:00+00:00",
      "fieldHash": "f07a606a9bd86c2e387738040be2d8898796ad8bcb074f55959d0d21a8aacc5c"
    },
    {
      "uid": "custom:custom_1784687415_2512",
      "id": "custom_1784687415_2512",
      "source": "custom",
      "name": "AL-Quran Full audio",
      "method": "GET",
      "path": "/api/quranaudio/",
      "desc": "Quran Audio API Wrapper adalah skrip/endpoint berbasis PHP yang mengambil data ayat Al-Qur'an beserta audio bacaannya secara otomatis, kemudian menyajikannya kembali dalam format JSON yang rapi",
      "folder": "Islami",
      "subfolder": "quranaudio",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "surah",
          "t": "string",
          "r": 0,
          "d": "1"
        },
        {
          "n": "surat",
          "t": "string",
          "r": 0,
          "d": "1"
        },
        {
          "n": "mode",
          "t": "string",
          "r": 0,
          "d": "full"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/quranaudio/?surah=1&surat=1&mode=full",
      "updatedAt": "2026-11-10T15:58:40+00:00",
      "createdAt": "2026-11-10T15:58:40+00:00",
      "fieldHash": "5614759415a516e6255cc5dcd6b25cfd77f055794a228ec958989638a3838ca3"
    },
    {
      "uid": "custom:custom_1784766765_1656",
      "id": "custom_1784766765_1656",
      "source": "custom",
      "name": "Instagram view",
      "method": "GET",
      "path": "/api/instagramview/",
      "desc": "api Untuk suntik Instagram Reals vidio",
      "folder": "SMM",
      "subfolder": "Instagramview",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url reals vidio"
        },
        {
          "n": "quantity",
          "t": "string",
          "r": 0,
          "d": "jumlah"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/instagramview/?url=&quantity=100",
      "updatedAt": "2026-07-23T00:32:45+00:00",
      "createdAt": "2026-07-23T00:32:45+00:00",
      "fieldHash": "5eb2302b078f3949a30c3ae46af488281455ca26b7c6cded77bb9bb1587294e7"
    },
    {
      "uid": "custom:custom_1784776312_3257",
      "id": "custom_1784776312_3257",
      "source": "custom",
      "name": "WhatsApp Channel member",
      "method": "GET",
      "path": "/api/channelmem/",
      "desc": "Api Endpoint untuk menambah Member saluran",
      "folder": "SMM",
      "subfolder": "WhatsApp",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan link channel kamu"
        },
        {
          "n": "quantity",
          "t": "string",
          "r": 0,
          "d": "jumlah"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/channelmem/?url=&quantity=",
      "updatedAt": "2026-07-23T03:11:52+00:00",
      "createdAt": "2026-07-23T03:11:52+00:00",
      "fieldHash": "39f12235fc9194123c7943ca1f41bf4d07af42fb711e46ba9fafbf1b7e9d7653"
    },
    {
      "uid": "custom:custom_1784788119_6741",
      "id": "custom_1784788119_6741",
      "source": "custom",
      "name": "toqr",
      "method": "GET",
      "path": "/tools/toqr",
      "desc": "buat url jadi QR",
      "folder": "Tools",
      "subfolder": "toqr",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url foto dll bebas"
        }
      ],
      "ex": "https://api.nexadev.my.id/tools/toqr/?url=https://clooud.my.id/uploder/uploads/ISsVGW.jpg",
      "updatedAt": "2026-07-23T06:28:39+00:00",
      "createdAt": "2026-07-23T06:28:39+00:00",
      "fieldHash": "1f354492c7a7d99a87f415a1f6c68f63ea7a007659997b4091b31aa3d323563f"
    },
    {
      "uid": "custom:custom_1785072413_9881",
      "id": "custom_1785072413_9881",
      "source": "custom",
      "name": "Spotify",
      "method": "GET",
      "path": "/api/spotify",
      "desc": "Mengambil metadata lengkap lagu Spotify beserta direct link unduhan MP3 dalam format JSON.",
      "folder": "Downloader",
      "subfolder": "spotify",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://open.spotify.com/track/5vQSU3pxA9atqN6zMrcTU7?si=jEdF4DG3R2ShotykgqJE4A&utm_source=copy-link"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/spotify/?url=https://open.spotify.com/track/5vQSU3pxA9atqN6zMrcTU7?si=jEdF4DG3R2ShotykgqJE4A&utm_source=copy-link",
      "updatedAt": "2026-07-26T13:26:53+00:00",
      "createdAt": "2026-07-26T13:26:53+00:00",
      "fieldHash": "50bdb03f75b67a4c99f9a053b7dd8de40ad23f0548e3a859773be0125cbd9a4e"
    },
    {
      "uid": "custom:custom_1785073255_3082",
      "id": "custom_1785073255_3082",
      "source": "custom",
      "name": "Instagram Stories",
      "method": "GET",
      "path": "/api/igstories/",
      "desc": "API untuk mengambil seluruh media Instagram Story aktif (foto/video) dari username tertentu dalam bentuk array media JSON.",
      "folder": "Downloader",
      "subfolder": "igstories",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username Ig nya"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/igstories/?username=",
      "updatedAt": "2026-07-26T13:40:55+00:00",
      "createdAt": "2026-07-26T13:40:55+00:00",
      "fieldHash": "f61f4608c31254d1fcb8f9722dd20d49d04a856604ce7efed6d8a68e8631b30a"
    },
    {
      "uid": "custom:custom_1785127663_2096",
      "id": "custom_1785127663_2096",
      "source": "custom",
      "name": "mediafire",
      "method": "GET",
      "path": "/api/mediafire",
      "desc": "API untuk melakukan bypass dan meng-extrak direct download link dari URL Mediafire beserta informasi file nama file, ukuran, tipe MIME",
      "folder": "Downloader",
      "subfolder": "alok",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url nya"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/mediafire/?url=https://www.mediafire.com/file/v7rlj8ngxj1621f/Nexa_Bot_v1.0.0.zip/file",
      "updatedAt": "2026-07-27T04:48:21+00:00",
      "createdAt": "2026-07-27T04:48:21+00:00",
      "fieldHash": "a97eb21ef47f28fa246b1a913d2adb493abf05ba6dbc543a617aed14670b2a76"
    },
    {
      "uid": "custom:custom_1785129748_6180",
      "id": "custom_1785129748_6180",
      "source": "custom",
      "name": "upscale",
      "method": "GET",
      "path": "/api/upscale",
      "desc": "API untuk memperjelas, menjernihkan, dan meningkatkan resolusi gambar (HD Image Upscaling) secara otomatis dari URL gambar.",
      "folder": "Tools",
      "subfolder": "upscale",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "kasih gambar nya pakai url uploder.nexadev.my.id"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/upscale/?url=https://clooud.my.id/uploder/uploads/QdhzJe.jpg",
      "updatedAt": "2026-07-27T05:22:28+00:00",
      "createdAt": "2026-07-27T05:22:28+00:00",
      "fieldHash": "93aab77de44582ecbc9eb95e840365dbfaaa130456977a790ef9b96e73ac1e42"
    },
    {
      "uid": "custom:custom_1785133957_8366",
      "id": "custom_1785133957_8366",
      "source": "custom",
      "name": "upscale v1",
      "method": "GET",
      "path": "/api/upscale1",
      "desc": "API generasi terbaru untuk meng-upscale dan memperjelas resolusi gambar secara instan dengan kustomisasi tingkat perbesaran (resolusi), langsung mengembalikan raw binary image.",
      "folder": "Tools",
      "subfolder": "upscalev1",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "https://clooud.my.id/uploder/uploads/QdhzJe.jpg"
        },
        {
          "n": "resolusi",
          "t": "string",
          "r": 0,
          "d": "2/4"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/upscale1/?url=https://clooud.my.id/uploder/uploads/QdhzJe.jpg&resolusi=4",
      "updatedAt": "2026-07-27T06:32:37+00:00",
      "createdAt": "2026-07-27T06:32:37+00:00",
      "fieldHash": "7b93e815a8f3136e1019e0e5142f46a86d52464fb14980891f387e83e60dd417"
    },
    {
      "uid": "custom:custom_1785134286_4890",
      "id": "custom_1785134286_4890",
      "source": "custom",
      "name": "pinterest",
      "method": "GET",
      "path": "/api/pin",
      "desc": "API untuk mengunduh media dari link Pinterest (berupa gambar kualitas tinggi atau video MP3/MP4) beserta detail metadata postingan.",
      "folder": "Downloader",
      "subfolder": "pinv2",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url kamu"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/pin/?url=https://pin.it/5TJ3CCrNF",
      "updatedAt": "2026-07-27T06:38:06+00:00",
      "createdAt": "2026-07-27T06:38:06+00:00",
      "fieldHash": "d683fd20a279d0023d4a5a8d509cd7f0ec05d91e5c27c2eae639757cb1e51aae"
    },
    {
      "uid": "custom:custom_1785291454_6894",
      "id": "custom_1785291454_6894",
      "source": "custom",
      "name": "wink",
      "method": "GET",
      "path": "/api/wink",
      "desc": "API berbasis AI untuk menganimasi foto wajah statis dengan (wink) dan memperjelas detail wajah secara otomatis dari URL gambar.",
      "folder": "Tools",
      "subfolder": "wink",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url gambar"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/wink/?url=https://clooud.my.id/uploder/uploads/XIxbPP.jpg",
      "updatedAt": "2026-07-29T02:17:34+00:00",
      "createdAt": "2026-07-29T02:17:34+00:00",
      "fieldHash": "7e4fff6fba8df30ce7cc84fff3d4096453fda47b8356e28dfe9fe87b93d200b8"
    },
    {
      "uid": "custom:custom_1785292336_2504",
      "id": "custom_1785292336_2504",
      "source": "custom",
      "name": "ytmp4",
      "method": "GET",
      "path": "/api/ytmp4",
      "desc": "API untuk mengunduh video atau audio dari YouTube dengan kustomisasi tipe media (video/audio) dan pilihan kualitas resolusi (360p, 720p, 1080p) beserta metadata lengkap video.",
      "folder": "Downloader",
      "subfolder": "ytmp4",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan link yt"
        },
        {
          "n": "type",
          "t": "string",
          "r": 0,
          "d": "video/audio"
        },
        {
          "n": "quality",
          "t": "string",
          "r": 0,
          "d": "720p"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ytmp4/?url=https://youtu.be/gQmLrZw5Jlg?si=LZWsf2kY90HG9nEo&type=video&quality=720p",
      "updatedAt": "2026-07-29T02:32:16+00:00",
      "createdAt": "2026-07-29T02:32:16+00:00",
      "fieldHash": "5ccc9f883e1a281ff95f6903e884932a30bdc6a3728856df83edaac82ef7644c"
    },
    {
      "uid": "custom:custom_1785292774_7205",
      "id": "custom_1785292774_7205",
      "source": "custom",
      "name": "Spotify playlist",
      "method": "GET",
      "path": "/api/spotifypl",
      "desc": "API untuk mengambil detail metadata lagu Spotify (judul, artis, thumbnail, durasi, preview audio) beserta direct link unduhan MP3 secara otomatis.",
      "folder": "Downloader",
      "subfolder": "Spotifyplaylist",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url playlist"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/spotifypl/?url=https://open.spotify.com/playlist/6Tp1XghEcLfAsZfwHZA6dK?si=FtE2Y1DsSKiy5csMSmrYXw&utm_source=copy-link&pi=TXUyK1-lRRKQC",
      "updatedAt": "2026-07-29T02:39:34+00:00",
      "createdAt": "2026-07-29T02:39:34+00:00",
      "fieldHash": "9b2d306b1de0218a84d7ef6b1b21841eb381bf247ab08f15b549232c9b2bab8b"
    },
    {
      "uid": "custom:custom_1785293294_3057",
      "id": "custom_1785293294_3057",
      "source": "custom",
      "name": "YouTube playlist",
      "method": "GET",
      "path": "/api/ytplaylist",
      "desc": "API untuk mengamankan daftar seluruh video dari playlist YouTube secara sekaligus, lengkap dengan informasi channel, total durasi, daftar item, serta link unduhan.",
      "folder": "Downloader",
      "subfolder": "YouTube playlist",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url playlist"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ytplaylist/?url=https://youtube.com/playlist?list=PLnQvfeVegcJbjCnML6FdusK-rl-oDRMXJ&si=5Y98HQ_qMhovarVr",
      "updatedAt": "2026-07-29T02:48:14+00:00",
      "createdAt": "2026-07-29T02:48:14+00:00",
      "fieldHash": "fde769342c8763b2ddc3fceba8958f431a547ffacfc838737459303e651dae73"
    },
    {
      "uid": "custom:custom_1785293718_6414",
      "id": "custom_1785293718_6414",
      "source": "custom",
      "name": "yt video",
      "method": "GET",
      "path": "/api/ytvideo",
      "desc": "API untuk melakukan pencarian video berdasarkan kata kunci (query) beserta informasi detail video dan direct link unduhan secara otomatis",
      "folder": "Downloader",
      "subfolder": "ytvideo",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "masukan judul video"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ytvideo/?q=cacamelon",
      "updatedAt": "2026-07-29T02:55:41+00:00",
      "createdAt": "2026-07-29T02:55:41+00:00",
      "fieldHash": "332c9c086c29ee49425e060d3b2558039edcc9a23ca510ce43fd401e88b341ea"
    },
    {
      "uid": "custom:custom_1785294130_4213",
      "id": "custom_1785294130_4213",
      "source": "custom",
      "name": "c.ai",
      "method": "GET",
      "path": "/ai/cai",
      "desc": "API untuk melakukan pencarian karakter AI di platform Character.AI berdasarkan kata kunci (query), mengembalikan daftar bot/karakter lengkap beserta Character ID, avatar, dan deskripsi profilnya.",
      "folder": "AI",
      "subfolder": "cai",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "sukuna"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/cai/?q=sukuna",
      "updatedAt": "2026-07-29T03:02:54+00:00",
      "createdAt": "2026-07-29T03:02:54+00:00",
      "fieldHash": "6bf731982e04301f1d18b064191254d9ecd181181c536a89282d05edb1dec859"
    },
    {
      "uid": "custom:custom_1785329516_6185",
      "id": "custom_1785329516_6185",
      "source": "custom",
      "name": "stalker ff",
      "method": "GET",
      "path": "/api/ff",
      "desc": "API untuk memverifikasi dan mengambil Nickname/In-Game Name (IGN) akun Free Fire berdasarkan User ID secara otomatis.",
      "folder": "Tools",
      "subfolder": "stalkerff",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "id",
          "t": "string",
          "r": 0,
          "d": "masukan id ff"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ff/?id=7606762852",
      "updatedAt": "2026-07-29T12:51:56+00:00",
      "createdAt": "2026-07-29T12:51:56+00:00",
      "fieldHash": "66fa423057b70fc7f62b36685151a2a30754e74dd57264d6e81ad3908f3c3666"
    },
    {
      "uid": "custom:custom_1785330076_3438",
      "id": "custom_1785330076_3438",
      "source": "custom",
      "name": "stalker ml",
      "method": "GET",
      "path": "/api/ml",
      "desc": "API untuk memverifikasi serta mengekstrak Nickname/In-Game Name (IGN) akun Mobile Legends: Bang Bang berdasarkan User ID dan Server/Zone ID secara otomatis.",
      "folder": "Tools",
      "subfolder": "stalkerml",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "id",
          "t": "string",
          "r": 0,
          "d": "masukan id"
        },
        {
          "n": "zone",
          "t": "string",
          "r": 0,
          "d": "masukan zone"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ml/?id=134972929&zone=2687",
      "updatedAt": "2026-07-29T13:01:36+00:00",
      "createdAt": "2026-07-29T13:01:36+00:00",
      "fieldHash": "2cf692a651bb3a1f4a11a28bfe2817ff5a9016cfbfea615bbb9dd375bedc443d"
    },
    {
      "uid": "custom:custom_1785330594_5348",
      "id": "custom_1785330594_5348",
      "source": "custom",
      "name": "stalker pubg",
      "method": "GET",
      "path": "/api/pubg",
      "desc": "API untuk memverifikasi serta mengambil Nickname/In-Game Name (IGN) akun PUBG Mobile berdasarkan Character ID/User ID secara otomatis.",
      "folder": "Tools",
      "subfolder": "pubg",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "id",
          "t": "string",
          "r": 0,
          "d": "masukan id PUBG mu wok"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/pubg/?id=5119961143",
      "updatedAt": "2026-07-29T13:09:54+00:00",
      "createdAt": "2026-07-29T13:09:54+00:00",
      "fieldHash": "bad14ac045d45fa87d006170ce430c2b97f320fab0de8ec692089d11137211da"
    },
    {
      "uid": "custom:custom_1785330922_6030",
      "id": "custom_1785330922_6030",
      "source": "custom",
      "name": "Roblox Stalker",
      "method": "GET",
      "path": "/api/roblox",
      "desc": "API untuk memverifikasi dan mengambil informasi lengkap profil pengguna Roblox (User ID, status, tanggal bergabung, avatar, bio, dll) berdasarkan username secara otomatis.",
      "folder": "Tools",
      "subfolder": "roblox",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username mu wok"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/roblox/?username=Linkmon99",
      "updatedAt": "2026-07-29T18:38:43+00:00",
      "createdAt": "2026-07-29T18:38:43+00:00",
      "fieldHash": "7fdae6972b0b00b3213f413db8be196cb7d12e9b136db5d8a2392a4f2eff79e5"
    },
    {
      "uid": "custom:custom_1785331388_5108",
      "id": "custom_1785331388_5108",
      "source": "custom",
      "name": "IMG to promt",
      "method": "GET",
      "path": "/ai/imgtopromt",
      "desc": "API untuk menganalisis gambar dari URL dan mengonversinya secara otomatis menjadi kalimat deskripsi/prompt teks AI bergaya Midjourney/Stable Diffusion.",
      "folder": "AI",
      "subfolder": "imgtopromt",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url foto"
        }
      ],
      "ex": "https://api.nexadev.my.id/ai/imgtopromt/?url=https://clooud.my.id/uploder/uploads/tpRbqq.jpg",
      "updatedAt": "2026-07-29T18:42:29+00:00",
      "createdAt": "2026-07-29T18:42:29+00:00",
      "fieldHash": "5718d6af8e929f89630163e48788dd77706848d9c0ff0906fdfb1b79b037e138"
    },
    {
      "uid": "custom:custom_1785331641_2320",
      "id": "custom_1785331641_2320",
      "source": "custom",
      "name": "remini",
      "method": "GET",
      "path": "/api/remini",
      "desc": "API untuk meningkatkan kualitas visual gambar (upscale/HD) dan memperjelas detail foto buram secara otomatis menggunakan teknologi AI Remini",
      "folder": "Tools",
      "subfolder": "remini",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url foto"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/remini?url=https://clooud.my.id/uploder/uploads/tpRbqq.jpg",
      "updatedAt": "2026-07-29T13:41:33+00:00",
      "createdAt": "2026-07-29T13:41:33+00:00",
      "fieldHash": "9ff47f1a765a0048fb6dea94a07d86800a386f378a92d0418e8d713213f4b998"
    },
    {
      "uid": "custom:custom_1785332203_1108",
      "id": "custom_1785332203_1108",
      "source": "custom",
      "name": "ss tablet",
      "method": "GET",
      "path": "/api/ss",
      "desc": "API untuk menangkap tampilan (screenshot) dari halaman situs web secara otomatis dalam bentuk gambar dengan opsi tampilan desktop maupun mobile.",
      "folder": "Tools",
      "subfolder": "sstablet",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url website nya"
        },
        {
          "n": "device",
          "t": "string",
          "r": 0,
          "d": "tablet"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ss/?url=https://api.nexadev.my.id&device=tablet",
      "updatedAt": "2026-07-29T13:36:43+00:00",
      "createdAt": "2026-07-29T13:36:43+00:00",
      "fieldHash": "27fc56af0bb264a5458e180454584a4be99e8f5de32b97bdc568d1b2c3863c57"
    },
    {
      "uid": "custom:custom_1785332339_6470",
      "id": "custom_1785332339_6470",
      "source": "custom",
      "name": "ss phone",
      "method": "GET",
      "path": "/api/ss",
      "desc": "API untuk menangkap tampilan (screenshot) dari halaman situs web secara otomatis dalam bentuk gambar dengan opsi tampilan desktop maupun mobile.",
      "folder": "Tools",
      "subfolder": "ssphone",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url website"
        },
        {
          "n": "device",
          "t": "string",
          "r": 0,
          "d": "phone"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ss/?url=https://api.nexadev.my.id&device=phone",
      "updatedAt": "2026-07-29T13:41:15+00:00",
      "createdAt": "2026-07-29T13:41:15+00:00",
      "fieldHash": "e2041a7084addf6aafb76d00cf95b2dc8987cbddd7cb73fe587302ffa599f104"
    },
    {
      "uid": "custom:custom_1785332443_8094",
      "id": "custom_1785332443_8094",
      "source": "custom",
      "name": "ss desktop",
      "method": "GET",
      "path": "/api/ss",
      "desc": "API untuk menangkap tampilan (screenshot) dari halaman situs web secara otomatis dalam bentuk gambar dengan opsi tampilan desktop maupun mobile.",
      "folder": "Tools",
      "subfolder": "ssdesktop",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "url website"
        },
        {
          "n": "device",
          "t": "string",
          "r": 0,
          "d": "desktop"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ss/?url=https://api.nexadev.my.id&device=desktop",
      "updatedAt": "2026-07-29T13:41:05+00:00",
      "createdAt": "2026-07-29T13:41:05+00:00",
      "fieldHash": "23427bf3de5aebbfa140c749f7028c5121caa60daae2f8448ada3bd21c720d4b"
    },
    {
      "uid": "custom:custom_1785425531_6123",
      "id": "custom_1785425531_6123",
      "source": "custom",
      "name": "lyric get",
      "method": "GET",
      "path": "/api/lyric",
      "desc": "API untuk  mengekstrak teks lirik lagu secara utuh berdasarkan link direct URL penyedia lirik (seperti Genius).",
      "folder": "Search",
      "subfolder": "lyricget",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "masukan url lyric"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/lyric/?q=https://genius.com/Drake-hate-sleeping-alone-lyrics",
      "updatedAt": "2026-08-15T00:48:54+00:00",
      "createdAt": "2026-08-15T00:48:54+00:00",
      "fieldHash": "9d5046a42f1700d3cc19f2ce6f3d48813e4a4b36316503f4a7c51bd384452ee1"
    },
    {
      "uid": "custom:custom_1785425590_5832",
      "id": "custom_1785425590_5832",
      "source": "custom",
      "name": "lyric",
      "method": "GET",
      "path": "/api/lyric",
      "desc": "API untuk melakukan pencarian daftar lirik lagu berdasarkan judul, nama penyanyi, atau potongan lirik. Mengembalikan daftar list hasil pencarian yang berisi judul lagu dan URL lirik terkait.",
      "folder": "Search",
      "subfolder": "lyric",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "search lyric"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/lyric/?q=alone",
      "updatedAt": "2026-08-15T00:48:42+00:00",
      "createdAt": "2026-08-15T00:48:42+00:00",
      "fieldHash": "cfdab328ef7905bedceb5b0d414d6a425d8d91e1b7b559046fb56d5088b77a24"
    },
    {
      "uid": "custom:custom_1786268773_4934",
      "id": "custom_1786268773_4934",
      "source": "custom",
      "name": "tiktok stalker",
      "method": "GET",
      "path": "/api/tiktokstalker",
      "desc": "API untuk mengekstrak dan memverifikasi detail profil akun TikTok (User ID, foto profil, statistik followers, following, total suka, status verifikasi, hingga bio) berdasarkan username secara otomatis.",
      "folder": "Tools",
      "subfolder": "tiktokstalker",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username tiktok"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/tiktokstalker/?username=nexadevv",
      "updatedAt": "2026-08-09T09:46:13+00:00",
      "createdAt": "2026-08-09T09:46:13+00:00",
      "fieldHash": "93b4ec21fc348c11318291a850fb08809df66ec2b0d38a4c909104fc011f704c"
    },
    {
      "uid": "custom:custom_1786270010_9211",
      "id": "custom_1786270010_9211",
      "source": "custom",
      "name": "stalker Instagram",
      "method": "GET",
      "path": "/api/instagramstalker",
      "desc": "API untuk memverifikasi dan mengekstrak informasi detail profil akun Instagram (User ID, foto profil HD, nama lengkap, jumlah postingan, followers, following, bio, status verifikasi, hingga status privat) secara otomatis berdasarkan username.",
      "folder": "Tools",
      "subfolder": "Instagramstalker",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username Instagram"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/instagramstalker/?username=Kyzeee48",
      "updatedAt": "2026-08-09T10:07:24+00:00",
      "createdAt": "2026-08-09T10:07:24+00:00",
      "fieldHash": "1a3d237621ee45791942221b29b277387dc0035709172b590eddc6f18aa18850"
    },
    {
      "uid": "custom:custom_1786272545_9597",
      "id": "custom_1786272545_9597",
      "source": "custom",
      "name": "stalker Twitter",
      "method": "GET",
      "path": "/api/stalkertwiter",
      "desc": "API untuk memverifikasi dan mengekstrak informasi profil pengguna Twitter/X (User ID, foto profil, header banner, nama lengkap, jumlah tweet, followers, following, lokasi, bio, hingga tanggal bergabung) berdasarkan username secara otomatis.",
      "folder": "Tools",
      "subfolder": "stalkertwiter",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username Twitter"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/stalkertwiter/?username=",
      "updatedAt": "2026-08-09T10:49:05+00:00",
      "createdAt": "2026-08-09T10:49:05+00:00",
      "fieldHash": "b32565507edd2811d37e8c75c9a3b8788324afc184f92bd8fc91b4c97693905a"
    },
    {
      "uid": "custom:custom_1786276860_3663",
      "id": "custom_1786276860_3663",
      "source": "custom",
      "name": "github stalker",
      "method": "GET",
      "path": "/api/githubstalker",
      "desc": "API untuk memverifikasi dan mengekstrak informasi detail profil pengguna GitHub (User ID, avatar HD, nama lengkap, bio, jumlah repositori publik, gists, followers, following, lokasi, email, tautan blog, hingga tanggal akun dibuat) secara otomatis berdasarkan username.",
      "folder": "Tools",
      "subfolder": "ghstalker",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": "masukan username github"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/githubstalker/?username=skayhayato-cmyk",
      "updatedAt": "2026-08-09T12:01:44+00:00",
      "createdAt": "2026-08-09T12:01:44+00:00",
      "fieldHash": "d7467415d9d8ec222d45607059f86031b4c37ef4819a27e5dd3169535a6afb03"
    },
    {
      "uid": "custom:custom_1786539989_4261",
      "id": "custom_1786539989_4261",
      "source": "custom",
      "name": "Lahelu search",
      "method": "GET",
      "path": "/api/lahelu",
      "desc": "Untuk mencari meme yg ada di lahelu",
      "folder": "Search",
      "subfolder": "lahelu",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "query",
          "t": "string",
          "r": 0,
          "d": "meme"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/lahelu/?query=sad",
      "updatedAt": "2026-08-14T19:42:35+00:00",
      "createdAt": "2026-08-14T19:42:35+00:00",
      "fieldHash": "89b30d0a851ba16320573f6a0f0614fd2704c475c06e3db522b78352329fe9f4"
    },
    {
      "uid": "custom:custom_1786581109_1167",
      "id": "custom_1786581109_1167",
      "source": "custom",
      "name": "sound effect search",
      "method": "GET",
      "path": "/api/soundeffect",
      "desc": "Endpoint ini berfungsi untuk melakukan pencarian efek suara (sound effect) meme berdasarkan kata kunci (query).",
      "folder": "Search",
      "subfolder": "soundeffect",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": "sad"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/soundeffect/?q=sad",
      "updatedAt": "2026-08-14T04:51:52+00:00",
      "createdAt": "2026-08-14T04:51:52+00:00",
      "fieldHash": "9b572bf92f1ac12db464548362948a222a5ffc3b79270a29216f92942ea82d47"
    },
    {
      "uid": "custom:custom_1786581235_4978",
      "id": "custom_1786581235_4978",
      "source": "custom",
      "name": "sound effect detail",
      "method": "GET",
      "path": "/api/soundeffect/detail",
      "desc": "detail dari spesifik efek suara MyInstants. Dengan memberikan URL halaman MyInstants yang valid, sistem akan melakukan ekstraksi meta data untuk mengembalikan informasi lengkap, termasuk judul asli dan direct link file MP3 (audio) yang siap untuk diputar atau diunduh oleh client.",
      "folder": "Search",
      "subfolder": "soundeffect1",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/soundeffect/detail/?url=https://www.myinstants.com/en/instant/sad-violin-the-meme-one/",
      "updatedAt": "2026-08-14T04:52:02+00:00",
      "createdAt": "2026-08-14T04:52:02+00:00",
      "fieldHash": "6738a132ac98a590ef035b53d67fa86de1e7eb5bf9aea0483b47d9835d0a18aa"
    },
    {
      "uid": "custom:custom_1786697820_4799",
      "id": "custom_1786697820_4799",
      "source": "custom",
      "name": "detik search",
      "method": "GET",
      "path": "/api/detik",
      "desc": "Endpoint ini berfungsi untuk melakukan pencarian artikel berita di seluruh ekosistem Detikcom berdasarkan kata kunci (query).",
      "folder": "Search",
      "subfolder": "detiksearch",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "query",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/detik/?query=gempa",
      "updatedAt": "2026-08-14T08:57:00+00:00",
      "createdAt": "2026-08-14T08:57:00+00:00",
      "fieldHash": "3c51f3a207a255aed236aa360e3059a0da04feeabb193527d87b277f15e1e49d"
    },
    {
      "uid": "custom:custom_1786698336_4077",
      "id": "custom_1786698336_4077",
      "source": "custom",
      "name": "detik News",
      "method": "GET",
      "path": "/api/detiknews",
      "desc": "Endpoint ini digunakan untuk melakukan scraping daftar berita terbaru dan headline utama langsung dari halaman beranda DetikNews",
      "folder": "Info",
      "subfolder": "detiknews",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/detiknews/",
      "updatedAt": "2026-08-14T09:05:36+00:00",
      "createdAt": "2026-08-14T09:05:36+00:00",
      "fieldHash": "8f7262c6fbc64fdbcd9945b109b8697246d3aa35ffee91d42c51e3359b8cfe6c"
    },
    {
      "uid": "custom:custom_1786736845_8221",
      "id": "custom_1786736845_8221",
      "source": "custom",
      "name": "Kompas news",
      "method": "GET",
      "path": "/api/kompasnews",
      "desc": "untuk mendapatkan News berita di kompas.com",
      "folder": "Berita",
      "subfolder": "kompas news",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/kompasnews/",
      "updatedAt": "2026-08-14T19:47:25+00:00",
      "createdAt": "2026-08-14T19:47:25+00:00",
      "fieldHash": "e24f3bded80e4882c1138dc51a6d716b0f58944927fcdd25edcb6f509ba2410e"
    },
    {
      "uid": "custom:custom_1787366506_6675",
      "id": "custom_1787366506_6675",
      "source": "custom",
      "name": "Spotify download v2",
      "method": "GET",
      "path": "/api/spotify",
      "desc": "Api ini untuk mendownload Atau untuk mengambil meta data mp3",
      "folder": "Downloader",
      "subfolder": "Spotifydl",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url spotify"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/spotifyv2?url=https://open.spotify.com/track/5vQSU3pxA9atqN6zMrcTU7?si=XtbNv3PmQ4Gtbz8Ts1tIAQ&utm_source=copy-link&sci=spotify%3Acard-config%3A4RqxR7Vh1ZgcevwExir9GJ",
      "updatedAt": "2026-10-13T19:03:16+00:00",
      "createdAt": "2026-10-13T19:03:16+00:00",
      "fieldHash": "064a7c62c4b744a2635b818a210e7be94615ca6b35cc96b4eb129cae1b12eed1"
    },
    {
      "uid": "custom:custom_1787368331_3795",
      "id": "custom_1787368331_3795",
      "source": "custom",
      "name": "snapsave ig",
      "method": "GET",
      "path": "/api/sanapsave",
      "desc": "api ini untuk mengambil meta data dari snapsave",
      "folder": "Downloader",
      "subfolder": "snapsave",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": "masukan url instagram"
        }
      ],
      "ex": "https://api.nexadev.my.id/api/sanapsave?url=https://www.instagram.com/reel/Dbzp_KGTxOI/?igsi=OXdiMmlpMjIyeDc5",
      "updatedAt": "2026-10-10T22:15:45+00:00",
      "createdAt": "2026-10-10T22:15:45+00:00",
      "fieldHash": "286c914e500889179e91c8cc0374480f2a53ccb94558a1e5b753775041018540"
    },
    {
      "uid": "custom:custom_1787373081_9696",
      "id": "custom_1787373081_9696",
      "source": "custom",
      "name": "pinterest search",
      "method": "GET",
      "path": "/api/pin",
      "desc": "untuk mencari metadata Pinterest",
      "folder": "Search",
      "subfolder": "pinss",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexaadev.my.id/api/pin?q=anime",
      "updatedAt": "2026-08-22T04:31:21+00:00",
      "createdAt": "2026-08-22T04:31:21+00:00",
      "fieldHash": "1143f0818d026a05a1924791dbf1e485ea59f06eebef75ecdd7b16b7f6c9c6d0"
    },
    {
      "uid": "custom:custom_1788025066_5178",
      "id": "custom_1788025066_5178",
      "source": "custom",
      "name": "bratvid2",
      "method": "GET",
      "path": "/api/bratvid2",
      "desc": "generate bratvide versi 2",
      "folder": "Canvas",
      "subfolder": "bratvid2",
      "outputType": "mp4",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/bratvid2/?text=nexa+nich🤑",
      "updatedAt": "2026-11-13T17:01:11+00:00",
      "createdAt": "2026-11-13T17:01:11+00:00",
      "fieldHash": "61c16328f080a5f290a415662703a90b0500db4d449c2e2b075dc6a8dcfc37f5"
    },
    {
      "uid": "custom:custom_1790344087_2966",
      "id": "custom_1790344087_2966",
      "source": "custom",
      "name": "stickerly detail",
      "method": "GET",
      "path": "/api/stickerget",
      "desc": "Untuk mengambil PNG,webp pada stickerly dengan lengkap",
      "folder": "Search",
      "subfolder": "stickerly",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/stickerget/?url=https://sticker.ly/s/75AT76",
      "updatedAt": "2026-09-25T13:48:07+00:00",
      "createdAt": "2026-09-25T13:48:07+00:00",
      "fieldHash": "effa1d3763f14557df5a01b7d1727148ac31fd5807f60e5f7b76465172c5b182"
    },
    {
      "uid": "custom:custom_1791240517_6695",
      "id": "custom_1791240517_6695",
      "source": "custom",
      "name": "ampreset",
      "method": "GET",
      "path": "/api/ampreset",
      "desc": "ampreset untuk mendapatkan url preset am dari comment,bio dll tiktok",
      "folder": "Tools",
      "subfolder": "ampreset",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ampreset/?url=https://vt.tiktok.com/ZSbQn3Sys/",
      "updatedAt": "2026-10-05T22:48:37+00:00",
      "createdAt": "2026-10-05T22:48:37+00:00",
      "fieldHash": "45725eb419d63cb3f2e383f0604d62bb14507eea579128d98f3d2f9e404388e8"
    },
    {
      "uid": "custom:custom_1793444499_5053",
      "id": "custom_1793444499_5053",
      "source": "custom",
      "name": "Netflix token",
      "method": "GET",
      "path": "/api/netflix",
      "desc": "Untuk generate Netflix token",
      "folder": "Tools",
      "subfolder": "Netflix token",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [
        {
          "n": "targetCountry",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/netflix?targetCountry=IN",
      "updatedAt": "2026-11-01T02:33:57+00:00",
      "createdAt": "2026-11-01T02:33:57+00:00",
      "fieldHash": "fdd1c74f244ba133d6339bd8f19ea7f95ac699bfdb8522a6965dbde9bdc0e281"
    },
    {
      "uid": "custom:custom_1793444567_2672",
      "id": "custom_1793444567_2672",
      "source": "custom",
      "name": "Netflix region",
      "method": "GET",
      "path": "/api/region",
      "desc": "untuk generate region yg tersedia",
      "folder": "Tools",
      "subfolder": "Netflix region",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari api.nexadev.my.id/home",
      "params": [],
      "ex": "https://api.nexadev.my.id/api/region",
      "updatedAt": "2026-10-31T11:02:47+00:00",
      "createdAt": "2026-10-31T11:02:47+00:00",
      "fieldHash": "a4f52b775115f3b2caa0b3bea86f6fc3181105d4a4320056dfb3f561b7f7039d"
    },
    {
      "uid": "custom:custom_1797464959_1190",
      "id": "custom_1797464959_1190",
      "source": "custom",
      "name": "deepseek-v4-flash",
      "method": "GET",
      "path": "/api/deepseek-v4-flash",
      "desc": "AI serbaguna dan cepat untuk kebutuhan sehari-hari, tanya jawab, bikin teks, terjemahan, hingga bantu ngoding & debug error.",
      "folder": "AI",
      "subfolder": "deepseek-v4-flash",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/deepseek-v4-flash/?text=apa itu php",
      "updatedAt": "2026-12-16T23:49:19+00:00",
      "createdAt": "2026-12-16T23:49:19+00:00",
      "fieldHash": "b7584b55672728a122d10b79de6b19133592e7533b419a5692c0ec8b84acac76"
    },
    {
      "uid": "custom:custom_1797610348_6535",
      "id": "custom_1797610348_6535",
      "source": "custom",
      "name": "cari preset capcut",
      "method": "GET",
      "path": "/api/capcutpreset",
      "desc": "cari preset capcut",
      "folder": "Tools",
      "subfolder": "capcutpreset",
      "outputType": "",
      "needKey": true,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/capcutpreset/?q=amnesia",
      "updatedAt": "2026-12-18T16:12:28+00:00",
      "createdAt": "2026-12-18T16:12:28+00:00",
      "fieldHash": "2da89a3f81c11003fa4e09b55c73d621db0d1befb01988d753a2a0fdebfd37de"
    },
    {
      "uid": "custom:custom_1797865824_1956",
      "id": "custom_1797865824_1956",
      "source": "custom",
      "name": "removebg v2",
      "method": "GET",
      "path": "/api/removebgv2",
      "desc": "untuk menghapus lantar belkanag",
      "folder": "Tools",
      "subfolder": "removebgv2",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "url",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/removebgv2/?url=https://clooud.my.id/uploder/uploads/qifebjnteq.jpg",
      "updatedAt": "2026-12-21T15:10:24+00:00",
      "createdAt": "2026-12-21T15:10:24+00:00",
      "fieldHash": "b1fbe145e7712482f31eae40763ad26ba31afa091e49f1da6f23586ce0b2b5f2"
    },
    {
      "uid": "custom:custom_1797883609_9904",
      "id": "custom_1797883609_9904",
      "source": "custom",
      "name": "chords search",
      "method": "GET",
      "path": "/api/chords",
      "desc": "untuk mencari chords",
      "folder": "Tools",
      "subfolder": "chords",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "q",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/chords/?q=amensia",
      "updatedAt": "2026-12-21T20:06:49+00:00",
      "createdAt": "2026-12-21T20:06:49+00:00",
      "fieldHash": "d213668377498bcdbea079e8462ea76c1b2422cf09521bece22716b607e23ca1"
    },
    {
      "uid": "custom:custom_1797883661_7702",
      "id": "custom_1797883661_7702",
      "source": "custom",
      "name": "chords details",
      "method": "GET",
      "path": "/api/chordsdetail",
      "desc": "untuk mendapatkan detail cord dari search",
      "folder": "Tools",
      "subfolder": "/api/chordsdetail",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "detail",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/chordsdetail/?detail=https://tabs.ultimate-guitar.com/tab/5-seconds-of-summer/amnesia-chords-1466985",
      "updatedAt": "2026-12-21T20:07:41+00:00",
      "createdAt": "2026-12-21T20:07:41+00:00",
      "fieldHash": "56b4fd5b3fbe954cc5738e46580772cfa7349b24be84800ca2841cea61965727"
    },
    {
      "uid": "custom:custom_1797887418_7331",
      "id": "custom_1797887418_7331",
      "source": "custom",
      "name": "ttp",
      "method": "GET",
      "path": "/api/ttp",
      "desc": "Convert text to centered PNG image",
      "folder": "Canvas",
      "subfolder": "ttp",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "text",
          "t": "string",
          "r": 0,
          "d": ""
        },
        {
          "n": "color",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/ttp/?text=hallo&color=fffff0",
      "updatedAt": "2026-12-21T21:11:34+00:00",
      "createdAt": "2026-12-21T21:11:34+00:00",
      "fieldHash": "630bbbee1fa9a796a85e6efe83a21e34d6537b89390b62903becb4af24eb5cc4"
    },
    {
      "uid": "custom:custom_1797976023_6865",
      "id": "custom_1797976023_6865",
      "source": "custom",
      "name": "fakeffold",
      "method": "GET",
      "path": "/api/fakeffold",
      "desc": "buat lobby canvas ff old",
      "folder": "Canvas",
      "subfolder": "ffold",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fakeffold/?username=nexa",
      "updatedAt": "2026-12-23T18:23:17+00:00",
      "createdAt": "2026-12-23T18:23:17+00:00",
      "fieldHash": "56129f0aa34bff71dcec9a882a9d928aec6220678b6cbb6748684ed4e7c8093a"
    },
    {
      "uid": "custom:custom_1797976413_4868",
      "id": "custom_1797976413_4868",
      "source": "custom",
      "name": "fakeml",
      "method": "GET",
      "path": "/api/fakeml",
      "desc": "fakeml",
      "folder": "Canvas",
      "subfolder": "fakeml",
      "outputType": "image",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "username",
          "t": "string",
          "r": 0,
          "d": ""
        },
        {
          "n": "avatar",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/fakeml/?username=nexa%20prikitiw&avatar=https://clooud.my.id/uploder/uploads/9oqmm3aso8.jpg",
      "updatedAt": "2026-12-22T21:53:33+00:00",
      "createdAt": "2026-12-22T21:53:33+00:00",
      "fieldHash": "794d849beb9db4aad0b31f6198c3ba9a604820a6586f28d94b99a225f5c6acd2"
    },
    {
      "uid": "custom:custom_1798052097_4566",
      "id": "custom_1798052097_4566",
      "source": "custom",
      "name": "supersus stalker",
      "method": "GET",
      "path": "/api/supersusstalk",
      "desc": "untuk mendapatkan username supersus",
      "folder": "Tools",
      "subfolder": "supersus",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "id",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/supersusstalk/?id=20183587",
      "updatedAt": "2026-12-23T18:55:33+00:00",
      "createdAt": "2026-12-23T18:55:33+00:00",
      "fieldHash": "d58f2c3e9a4067b5ea63215277047d621cba493de050519837045ce8fca38600"
    },
    {
      "uid": "custom:custom_1798064348_4382",
      "id": "custom_1798064348_4382",
      "source": "custom",
      "name": "pemain effotbal",
      "method": "GET",
      "path": "/api/efootbal",
      "desc": "cek details pemain bola dari game efootbal",
      "folder": "AI",
      "subfolder": "efootbal",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "name",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/efootbal/?name=ronaldo",
      "updatedAt": "2026-12-23T22:19:08+00:00",
      "createdAt": "2026-12-23T22:19:08+00:00",
      "fieldHash": "c08da1b4ba11a6b35270574b1c6f02a47df2e0ce2d23110dec2aaa94f36f538a"
    },
    {
      "uid": "custom:custom_1798064517_8120",
      "id": "custom_1798064517_8120",
      "source": "custom",
      "name": "cek clan coc",
      "method": "GET",
      "path": "/api/coc",
      "desc": "cek detail Clan coc",
      "folder": "Tools",
      "subfolder": "coc",
      "outputType": "",
      "needKey": false,
      "keyParam": "key",
      "keyDesc": "API Key Nexa dari dasbor registrasi.",
      "params": [
        {
          "n": "name",
          "t": "string",
          "r": 0,
          "d": ""
        }
      ],
      "ex": "https://api.nexadev.my.id/api/coc/?name=perjuangan",
      "updatedAt": "2026-12-23T22:21:57+00:00",
      "createdAt": "2026-12-23T22:21:57+00:00",
      "fieldHash": "b1d700b2f1de2bab1bfc7a7e57eb1002a08d9454b3e9dfb023d38be9df96485f"
    }
  ]
};
