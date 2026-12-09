const DB_NAME = 'PhotoMemoriesDB';
const DB_VERSION = 1;
const STORE_NAME = 'memories';

let db;
let memories = [];
let currentPhotoData = '';
let activeMemoryId = null;

const memoriesGrid = document.getElementById('memoriesGrid');
const emptyState = document.getElementById('emptyState');
const memoryCount = document.getElementById('memoryCount');
const memoryCountNumber = document.getElementById('memoryCountNumber');
const searchInput = document.getElementById('searchInput');

const uploadModal = document.getElementById('uploadModal');
const memoryForm = document.getElementById('memoryForm');
const photoInput = document.getElementById('photoInput');
const photoPreview = document.getElementById('photoPreview');
const dropzonePlaceholder = document.getElementById('dropzonePlaceholder');
const photoDropzone = document.getElementById('photoDropzone');
const memoryDateInput = document.getElementById('memoryDate');

const viewModal = document.getElementById('viewModal');

function openDatabase() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
}

function getAllMemories() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result.sort((a, b) => b.createdAt - a.createdAt));
    req.onerror = () => reject(req.error);
  });
}

function putMemory(item) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function removeMemory(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function resizePhoto(file, maxWidth = 1080, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatMemoryDate(dateStr, fallbackTimestamp) {
  if (dateStr) {
    const parsed = new Date(dateStr + 'T00:00:00');
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }
  }
  return new Date(fallbackTimestamp).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

function escapeText(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function renderMemories() {
  const term = searchInput.value.trim().toLowerCase();
  const list = memories.filter((m) =>
    m.title.toLowerCase().includes(term) ||
    m.description.toLowerCase().includes(term)
  );

  memoryCountNumber.textContent = memories.length;
  memoryCount.textContent = `${list.length} ${list.length === 1 ? 'memory' : 'memories'} shown`;

  if (list.length === 0) {
    memoriesGrid.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  memoriesGrid.innerHTML = list.map((m) => `
    <article class="memory-card" data-id="${escapeText(m.id)}">
      <div class="memory-photo-wrap">
        <img src="${m.photo}" alt="${escapeText(m.title)}" loading="lazy" />
      </div>
      <div class="memory-body">
        <span class="memory-date">${escapeText(formatMemoryDate(m.date, m.createdAt))}</span>
        <h3 class="memory-title">${escapeText(m.title)}</h3>
        <p class="memory-desc">${escapeText(m.description)}</p>
      </div>
    </article>
  `).join('');

  document.querySelectorAll('.memory-card').forEach((card) => {
    card.addEventListener('click', () => openViewModal(card.dataset.id));
  });
}

function openUploadModal() {
  memoryForm.reset();
  memoryDateInput.value = new Date().toISOString().slice(0, 10);
  currentPhotoData = '';
  photoPreview.src = '';
  photoPreview.classList.add('hidden');
  dropzonePlaceholder.classList.remove('hidden');
  uploadModal.classList.remove('hidden');
}

function closeUploadModal() {
  uploadModal.classList.add('hidden');
}

function openViewModal(id) {
  const item = memories.find((m) => m.id === id);
  if (!item) return;

  activeMemoryId = id;
  document.getElementById('viewPhoto').src = item.photo;
  document.getElementById('viewPhoto').alt = item.title;
  document.getElementById('viewDate').textContent = formatMemoryDate(item.date, item.createdAt);
  document.getElementById('viewTitle').textContent = item.title;
  document.getElementById('viewDescription').textContent = item.description;
  viewModal.classList.remove('hidden');
}

function closeViewModal() {
  viewModal.classList.add('hidden');
  activeMemoryId = null;
}

async function handleSelectedPhoto(file) {
  if (!file || !file.type.startsWith('image/')) return;
  currentPhotoData = await resizePhoto(file);
  photoPreview.src = currentPhotoData;
  photoPreview.classList.remove('hidden');
  dropzonePlaceholder.classList.add('hidden');
}

photoInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleSelectedPhoto(e.target.files[0]);
});

photoDropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  photoDropzone.classList.add('dragover');
});

photoDropzone.addEventListener('dragleave', () => photoDropzone.classList.remove('dragover'));

photoDropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  photoDropzone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleSelectedPhoto(e.dataTransfer.files[0]);
});

memoryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentPhotoData) {
    alert('Please choose a photo first.');
    return;
  }

  const entry = {
    id: 'mem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    title: document.getElementById('memoryTitle').value.trim(),
    date: memoryDateInput.value,
    description: document.getElementById('memoryDescription').value.trim(),
    photo: currentPhotoData,
    createdAt: Date.now()
  };

  await putMemory(entry);
  memories = await getAllMemories();
  renderMemories();
  closeUploadModal();
});

document.getElementById('deleteMemoryBtn').addEventListener('click', async () => {
  if (!activeMemoryId) return;
  if (confirm('Delete this photo memory?')) {
    await removeMemory(activeMemoryId);
    memories = await getAllMemories();
    renderMemories();
    closeViewModal();
  }
});

document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(memories, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `photo-memories-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById('importInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!Array.isArray(parsed)) throw new Error('Invalid format');
      for (const item of parsed) {
        if (item && item.id && item.title && item.photo) {
          await putMemory(item);
        }
      }
      memories = await getAllMemories();
      renderMemories();
      alert('Backup restored!');
    } catch {
      alert('Could not restore that file.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

searchInput.addEventListener('input', renderMemories);
document.getElementById('openUploadBtn').addEventListener('click', openUploadModal);
document.getElementById('emptyUploadBtn').addEventListener('click', openUploadModal);
document.getElementById('closeUploadBtn').addEventListener('click', closeUploadModal);
document.getElementById('cancelUploadBtn').addEventListener('click', closeUploadModal);
document.getElementById('closeViewBtn').addEventListener('click', closeViewModal);

uploadModal.addEventListener('click', (e) => {
  if (e.target === uploadModal) closeUploadModal();
});
viewModal.addEventListener('click', (e) => {
  if (e.target === viewModal) closeViewModal();
});

(async function init() {
  db = await openDatabase();
  memories = await getAllMemories();
  renderMemories();
})();
