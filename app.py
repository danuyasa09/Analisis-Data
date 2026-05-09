from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
import pandas as pd
import os

app = Flask(__name__, static_folder='.')
CORS(app)

# Gantilah URL di bawah ini dengan link "Publish to Web" (format CSV) milik Anda
CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSCVVs72-9OT62SZ4ZsCVc8B1C5u-0VrJA0VS3bCZuiEKPFzeEr9NSKTZ2dJ4qZQHTp4Yumy-P3hFbE/pub?output=csv"

# ─── LOAD & PARSE DATA ───────────────────────────────────────────────────────

def load_data():
    """Load data langsung dari Google Sheets URL secara real-time."""
    try:
        # Membaca CSV langsung dari internet menggunakan pandas
        df = pd.read_csv(CSV_URL)
        
        # Bersihkan spasi pada nama kolom
        df.columns = [c.strip() for c in df.columns]
        
        # Mapping kolom agar sesuai dengan logika frontend
        col_map = {
            'Nama Lengkap': 'nama',
            'Kelas': 'kelas',
            'Minat & Bakat': 'minat',
            'Setelah tamat, ingin melanjutkan kemana': 'rencana',
            'Timestamp': 'timestamp',
        }
        
        # Rename hanya jika kolom tersebut ada di CSV
        df = df.rename(columns={k: v for k, v in col_map.items() if k in df.columns})
        
        # Pastikan kolom utama ada dan bersihkan data string
        for col in ['nama', 'kelas', 'minat', 'rencana']:
            if col in df.columns:
                df[col] = df[col].astype(str).str.strip()
            else:
                df[col] = "" # Fallback jika kolom tidak ditemukan
                
        return df
    except Exception as e:
        print(f"[ERROR] Gagal mengambil data dari Google Sheets: {e}")
        # Jika gagal, kirim DataFrame kosong agar aplikasi tidak crash
        return pd.DataFrame(columns=['nama', 'kelas', 'minat', 'rencana'])


# ─── LOGIKA REKOMENDASI ──────────────────────────────────────────────────────

JURUSAN_KEYWORDS = {
    "Teknik Informatika": [
        "komputer", "coding", "programm", "software", "hardware", "jaringan",
        "tkj", "rpl", "it", "teknologi", "aplikasi", "web", "python", "cyber",
        "artificial", "ai", "data", "cloud", "server", "linux", "mikrotik",
    ],
    "Bisnis & Manajemen": [
        "bisnis", "wirausaha", "entrepreneur", "dagang", "jual", "marketing",
        "ekonomi", "akuntansi", "keuangan", "manajemen", "organisasi",
        "public speaking", "komunikasi", "negosiasi",
    ],
    "Desain & Seni Kreatif": [
        "seni", "desain", "gambar", "lukis", "kreatif", "fotografi", "video",
        "animasi", "musik", "tari", "teater", "film", "grafis", "ui", "ux",
    ],
    "Ilmu Sosial & Komunikasi": [
        "sosial", "ngoceh", "bicara", "presentasi", "jurnalis", "humas",
        "public relation", "psikologi", "pendidikan", "guru", "mengajar",
        "komunitas", "organisasi",
    ],
    "Teknik Mesin & Otomotif": [
        "mesin", "motor", "mobil", "otomotif", "mekanik", "las", "bengkel",
        "elektronik", "listrik", "teknik",
    ],
    "Pariwisata & Perhotelan": [
        "pariwisata", "hotel", "wisata", "tour", "masak", "kuliner", "chef",
        "hospitality",
    ],
    "Olahraga & Kesehatan": [
        "olahraga", "atletik", "bola", "basket", "renang", "paskib", "voli",
        "fisik", "kesehatan", "medis", "dokter", "perawat", "farmasi",
    ],
}

RENCANA_MAP = {
    "IT":         "Teknik Informatika",
    "Bisnis":     "Bisnis & Manajemen",
    "Pariwisata": "Pariwisata & Perhotelan",
    "Mesin":      "Teknik Mesin & Otomotif",
    "PNS":        "Ilmu Sosial & Komunikasi",
}

def hitung_rekomendasi(minat_text: str, rencana: str) -> dict:
    minat_lower = str(minat_text).lower()
    skor = {j: 0 for j in JURUSAN_KEYWORDS}

    # Scoring dari teks minat
    for jurusan, keywords in JURUSAN_KEYWORDS.items():
        for kw in keywords:
            if kw in minat_lower:
                skor[jurusan] += 2

    # Bobot rencana
    if rencana in RENCANA_MAP:
        target = RENCANA_MAP[rencana]
        skor[target] += 3

    ranked = sorted(skor.items(), key=lambda x: x[1], reverse=True)
    total = sum(s for _, s in ranked) or 1

    top3 = [
        {"jurusan": j, "skor": s, "persen": round(s / total * 100)}
        for j, s in ranked[:3]
    ]

    return {
        "rekomendasi_utama": ranked[0][0],
        "top3": top3,
        "skor_detail": dict(ranked),
    }


# ─── ENDPOINTS ───────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/style.css')
def css():
    return send_from_directory('.', 'style.css')

@app.route('/main.js')
def js():
    return send_from_directory('.', 'main.js')


@app.route('/api/siswa', methods=['GET'])
def get_siswa():
    try:
        df = load_data()
        data = df.to_dict(orient='records')
        return jsonify({"status": "ok", "total": len(data), "data": data})
    except Exception as e:
        return jsonify({"status": "error", "pesan": str(e)}), 500


@app.route('/api/statistik', methods=['GET'])
def get_statistik():
    try:
        df = load_data()
        if df.empty:
            return jsonify({"status": "ok", "total_siswa": 0, "pesan": "Data kosong"})

        total = len(df)
        dist_rencana = df['rencana'].value_counts().to_dict()
        dist_kelas = df['kelas'].value_counts().to_dict()

        rekomendasi_list = []
        for _, row in df.iterrows():
            hasil = hitung_rekomendasi(row['minat'], row['rencana'])
            rekomendasi_list.append(hasil['rekomendasi_utama'])

        dist_rekomendasi = {}
        for r in rekomendasi_list:
            dist_rekomendasi[r] = dist_rekomendasi.get(r, 0) + 1

        jurusan_terfavorit = max(dist_rekomendasi, key=dist_rekomendasi.get) if dist_rekomendasi else "-"

        return jsonify({
            "status": "ok",
            "total_siswa": total,
            "distribusi_rencana": dist_rencana,
            "distribusi_kelas": dist_kelas,
            "distribusi_rekomendasi": dist_rekomendasi,
            "jurusan_terfavorit": jurusan_terfavorit,
        })
    except Exception as e:
        return jsonify({"status": "error", "pesan": str(e)}), 500


@app.route('/api/analisis', methods=['POST'])
def analisis():
    try:
        body = request.get_json()
        nama = body.get('nama', '').strip()
        minat = body.get('minat', '').strip()
        rencana = body.get('rencana', '').strip()

        if not minat:
            return jsonify({"status": "error", "pesan": "Minat tidak boleh kosong"}), 400

        hasil = hitung_rekomendasi(minat, rencana)
        hasil['nama'] = nama
        hasil['status'] = 'ok'
        return jsonify(hasil)
    except Exception as e:
        return jsonify({"status": "error", "pesan": str(e)}), 500


# ─── RUN ─────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    if "GOOGLE_SHEETS" in CSV_URL:
        print("⚠️  Peringatan: Kamu belum mengganti CSV_URL dengan link milikmu!")
    
    print("✅  Server Wawasan Akademik berjalan di: http://localhost:5000")
    print("🌐  Data diambil langsung dari Google Sheets.")
    app.run(debug=True, port=5000)