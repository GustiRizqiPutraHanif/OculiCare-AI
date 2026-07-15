const MODEL_URL = './model/';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent';
const API_KEY_STORAGE_KEY = 'gemini_api_key';
const DEFAULT_API_KEY = 'AQ.Ab8RN6LbXbq1sO1mF40Hl0GVdOABWLbRYNyTB0lmSghVmx1PLg';

const preview = document.getElementById('preview');
const imageInput = document.getElementById('imageInput');
const predictButton = document.getElementById('predictButton');
const resultSection = document.getElementById('resultSection');
const resultList = document.getElementById('resultList');
const topResult = document.getElementById('topResult');
const statusBadge = document.getElementById('statusBadge');
const medicationSection = document.getElementById('medicationSection');
const medicationDetails = document.getElementById('medicationDetails');
const medicationLoading = document.getElementById('medicationLoading');
const medicationError = document.getElementById('medicationError');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const apiStatus = document.getElementById('apiStatus');
const apiStatusDot = document.getElementById('apiStatusDot');
const dropArea = document.getElementById('dropArea');
const emptyState = document.getElementById('emptyState');
const defaultImage = './assets/placeholder.svg';

let model;
let metadata;
const diseaseCache = {};

// Friendly display mapping for classes
const DISEASE_DISPLAY_NAMES = {
  'Normal': 'Mata Sehat (Normal)',
  'peradangan uvea': 'Peradangan Uvea (Uveitis)',
  'Kelopak mata': 'Gangguan Kelopak Mata (Blefaritis)',
  'Konjungtivitis': 'Konjungtivitis (Mata Merah)',
  'Katarak': 'Katarak'
};

function setStatus(message, type = 'loading') {
  let indicator = '';
  if (type === 'loading') {
    indicator = '<span class="pulse-dot"></span> ';
  }
  statusBadge.innerHTML = indicator + message;
  statusBadge.className = `badge badge--${type}`;
}

function resetResult() {
  resultList.innerHTML = '';
  topResult.innerHTML = '';
  resultSection.classList.add('hidden');
  medicationSection.classList.add('hidden');
  medicationDetails.innerHTML = '';
  medicationError.classList.add('hidden');
  medicationLoading.classList.add('hidden');
  if (emptyState) emptyState.classList.remove('hidden');
}

function getApiKey() {
  return localStorage.getItem(API_KEY_STORAGE_KEY) || DEFAULT_API_KEY;
}

function saveApiKey(key) {
  localStorage.setItem(API_KEY_STORAGE_KEY, key);
}

function updateApiStatus(message, type = 'success') {
  apiStatus.textContent = message;
  apiStatus.className = `api-status api-status--${type}`;
  
  if (apiStatusDot) {
    apiStatusDot.style.backgroundColor = type === 'success' ? 'var(--success)' : 'var(--error)';
    apiStatusDot.style.boxShadow = type === 'success' ? '0 0 8px var(--success)' : '0 0 8px var(--error)';
  }
}

function loadApiKey() {
  const key = getApiKey();
  if (key) {
    apiKeyInput.value = key;
    if (key === DEFAULT_API_KEY) {
      updateApiStatus('Menggunakan Kunci API Default', 'success');
    } else {
      updateApiStatus('Kunci API Tersimpan', 'success');
    }
  } else {
    updateApiStatus('Kunci API belum diatur', 'error');
  }
}

saveApiKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    updateApiStatus('Masukkan API key terlebih dahulu', 'error');
    return;
  }
  saveApiKey(key);
  updateApiStatus('Kunci API berhasil disimpan', 'success');
});

async function loadModel() {
  if (model) return model;

  try {
    setStatus('Memuat model...', 'loading');
    const modelURL = `${MODEL_URL}model.json`;
    const metadataURL = `${MODEL_URL}metadata.json`;

    model = await window.tmImage.load(modelURL, metadataURL);
    metadata = await fetch(metadataURL).then((r) => r.json());

    const friendlyClasses = metadata?.labels?.map(label => DISEASE_DISPLAY_NAMES[label] || label).join(', ') ?? 'Tidak ada label';
    setStatus(`Siap • ${friendlyClasses}`, 'ready');
    predictButton.disabled = false;
  } catch (error) {
    console.error(error);
    setStatus('Gagal memuat model', 'error');
    alert('Model tidak bisa dimuat. Pastikan file model ada di folder model/ dan server berjalan.');
  }

  return model;
}

function previewImage(file) {
  const reader = new FileReader();
  reader.onload = (event) => {
    preview.src = event.target.result;
    if (emptyState) emptyState.classList.remove('hidden');
    resultSection.classList.add('hidden');
    medicationSection.classList.add('hidden');
  };
  reader.readAsDataURL(file);
}

// Robust JSON extraction helper
function extractJSON(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      const potentialJson = text.substring(start, end + 1);
      try {
        return JSON.parse(potentialJson);
      } catch (innerError) {
        console.error('Failed parsing extracted JSON block:', innerError);
      }
    }
    throw e;
  }
}

async function getMedicationInfo(diseaseName) {
  if (diseaseName.toLowerCase() === 'normal') {
    return { 
      penyakit: 'Mata Sehat (Normal)', 
      deskripsi: 'Kondisi mata Anda terdeteksi normal dan sehat. Tidak ada indikasi penyakit mata yang terdeteksi dari foto yang diunggah.', 
      obat_sementara: [
        {
          nama: "Air Mata Buatan (Artificial Tears)",
          jenis: "tetes",
          keterangan: "Dapat digunakan bila mata terasa lelah, kering, atau perih ringan setelah beraktivitas di depan layar."
        }
      ], 
      catatan: 'Tetap jaga kesehatan mata dengan membatasi durasi menatap layar dan pastikan pencahayaan cukup saat membaca.' 
    };
  }

  if (diseaseCache[diseaseName]) return diseaseCache[diseaseName];

  const apiKey = getApiKey();
  if (!apiKey) return null;

  const formalName = DISEASE_DISPLAY_NAMES[diseaseName] || diseaseName;

  const prompt = `Anda adalah seorang dokter spesialis mata (oftalmolog) profesional. Berdasarkan penyakit mata "${formalName}" (atau nama aslinya: "${diseaseName}"), berikan informasi pertolongan pertama dan rekomendasi obat sementara yang aman dibeli di apotek tanpa resep dokter spesialis sebelum mereka memeriksakan diri langsung ke dokter.
Format jawaban harus berupa JSON SAJA (tanpa penjelasan pendahuluan/penutup, tanpa markdown, tanpa backticks \`\`\`json, pure JSON object):

{
  "penyakit": "nama penyakit dalam Bahasa Indonesia",
  "deskripsi": "penjelasan medis singkat yang menenangkan namun edukatif (2-3 kalimat)",
  "obat_sementara": [
    {
      "nama": "nama obat bebas/umum (misal: Tetes mata Nafazolin, Salep hidrokortison, kompres hangat, dll)",
      "jenis": "jenis obat (wajib pilih salah satu dari: 'tetes', 'salep', 'tablet', 'kompres')",
      "keterangan": "penjelasan singkat cara pemakaian, dosis pertolongan pertama, dan tujuan pemberiannya"
    }
  ],
  "catatan": "Peringatan darurat khusus mengenai gejala yang mengharuskan segera pergi ke UGD rumah sakit terdekat (misal penurunan tajam penglihatan mendadak, nyeri hebat, dll)"
}

Pastikan:
1. Isi informasi medis sangat akurat dan aman untuk pertolongan pertama.
2. Maksimal 3 obat sementara.
3. Kategori "jenis" harus tepat agar ikon yang muncul sesuai.
4. Gunakan Bahasa Indonesia yang ramah, sopan, dan mudah dipahami.`;

  try {
    const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1024,
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`HTTP ${response.status}: ${err}`);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Response kosong dari Gemini');

    const result = extractJSON(text);
    diseaseCache[diseaseName] = result;
    return result;
  } catch (error) {
    console.error('Gemini API error:', error);
    return null;
  }
}

function renderMedication(data) {
  medicationDetails.innerHTML = '';

  if (data.deskripsi) {
    const desc = document.createElement('p');
    desc.className = 'med-desc';
    desc.textContent = data.deskripsi;
    medicationDetails.appendChild(desc);
  }

  if (data.obat_sementara && data.obat_sementara.length > 0) {
    const list = document.createElement('div');
    list.className = 'med-list';

    data.obat_sementara.forEach((obat, i) => {
      const card = document.createElement('div');
      const typeClass = obat.jenis ? `med-card--${obat.jenis.toLowerCase()}` : '';
      card.className = `med-card ${typeClass}`;
      
      let typeLabel = obat.jenis;
      if (obat.jenis === 'tetes') typeLabel = 'Tetes Mata';
      else if (obat.jenis === 'salep') typeLabel = 'Salep Mata';
      else if (obat.jenis === 'tablet') typeLabel = 'Obat Minum';
      else if (obat.jenis === 'kompres') typeLabel = 'Kompres';

      card.innerHTML = `
        <div class="med-card-header">
          <span class="med-number">${i + 1}</span>
          <strong class="med-name">${obat.nama}</strong>
          <span class="med-type">${typeLabel}</span>
        </div>
        <p class="med-instructions">${obat.keterangan}</p>
      `;
      list.appendChild(card);
    });

    medicationDetails.appendChild(list);
  }

  if (data.catatan) {
    const note = document.createElement('div');
    note.className = 'med-note';
    note.innerHTML = `<strong>Peringatan Penting:</strong> ${data.catatan}`;
    medicationDetails.appendChild(note);
  }
}

async function detectImage() {
  const file = imageInput.files?.[0];

  if (!file) {
    alert('Pilih gambar terlebih dahulu.');
    return;
  }

  resetResult();
  if (emptyState) emptyState.classList.add('hidden');
  setStatus('Mendeteksi...', 'loading');

  try {
    await loadModel();

    const image = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = event.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const prediction = await model.predict(image);
    const sortedPrediction = [...prediction].sort((a, b) => b.probability - a.probability);

    const top = sortedPrediction[0];
    const topDisplayName = DISEASE_DISPLAY_NAMES[top.className] || top.className;
    
    topResult.innerHTML = `
      <strong>${topDisplayName}</strong>
      <span>Keyakinan: ${(top.probability * 100).toFixed(2)}%</span>
    `;

    sortedPrediction.forEach((item, index) => {
      const li = document.createElement('li');
      const percent = Math.round(item.probability * 100);
      const isTop = index === 0;
      if (isTop) li.className = 'highlighted';

      const displayName = DISEASE_DISPLAY_NAMES[item.className] || item.className;

      li.innerHTML = `
        <span class="result-label" title="${displayName}">${displayName}</span>
        <div class="result-bar"><span style="width:${percent}%"></span></div>
        <span class="result-percent">${percent}%</span>
      `;

      resultList.appendChild(li);
    });

    resultSection.classList.remove('hidden');
    setStatus('Selesai', 'ready');

    const topDisease = top.className;
    const apiKey = getApiKey();

    medicationSection.classList.remove('hidden');
    
    if (topDisease.toLowerCase() === 'normal') {
      medicationLoading.classList.add('hidden');
      renderMedication(await getMedicationInfo(topDisease));
    } else if (apiKey) {
      medicationLoading.classList.remove('hidden');
      medicationDetails.innerHTML = '';
      medicationError.classList.add('hidden');

      const medData = await getMedicationInfo(topDisease);
      medicationLoading.classList.add('hidden');

      if (medData) {
        renderMedication(medData);
      } else {
        medicationError.innerHTML = 'Gagal mendapatkan informasi obat dari Gemini. Pastikan <strong>Kunci API</strong> valid atau periksa koneksi internet Anda.';
        medicationError.classList.remove('hidden');
      }
    } else {
      medicationLoading.classList.add('hidden');
      medicationError.innerHTML = 'Harap simpan <strong>Kunci API Gemini</strong> terlebih dahulu pada menu pengaturan di sebelah kiri untuk melihat rekomendasi obat.';
      medicationError.classList.remove('hidden');
    }
  } catch (error) {
    console.error(error);
    setStatus('Deteksi gagal', 'error');
    alert('Tidak dapat mendeteksi gambar. Coba gunakan gambar lain.');
  }
}

// Drag and drop event listeners
if (dropArea) {
  ['dragenter', 'dragover'].forEach(eventName => {
    dropArea.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropArea.classList.add('drag-over');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropArea.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropArea.classList.remove('drag-over');
    }, false);
  });

  dropArea.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length > 0) {
      imageInput.files = files;
      previewImage(files[0]);
      detectImage();
    }
  });
}

imageInput.addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  if (file) {
    previewImage(file);
    detectImage();
  }
});

predictButton.addEventListener('click', detectImage);

window.addEventListener('DOMContentLoaded', async () => {
  preview.src = defaultImage;
  loadApiKey();
  await loadModel();
});

