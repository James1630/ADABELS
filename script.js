const uploadInput = document.getElementById("soundUpload");
const soundboard = document.getElementById("soundboard");
const musicUpload = document.getElementById("musicUpload");
const musicPlayer = document.getElementById("musicPlayer");
const musicLoop = document.getElementById("musicLoop");
const musicName = document.getElementById("musicName");
const uploadZone = document.getElementById("uploadZone");
const uploadBtn = document.getElementById("uploadBtn");
let db;

/* STATE */
let currentAudio = null;
let currentButton = null;

/* ========================== DB ========================== */
const dbRequest = indexedDB.open("MySoundboardDB", 4);

dbRequest.onupgradeneeded = (event) => {
  db = event.target.result;
  if (!db.objectStoreNames.contains("sounds")) {
    db.createObjectStore("sounds", { keyPath: "id", autoIncrement: true });
  }
  if (!db.objectStoreNames.contains("music")) {
    db.createObjectStore("music", { keyPath: "id" });
  }
};

dbRequest.onsuccess = (event) => {
  db = event.target.result;
  loadSounds();
  loadMusic();
};

dbRequest.onerror = () => console.error("IndexedDB error");

/* ========================== MUSIC SAVE + LOAD ========================== */
musicUpload.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const buffer = await file.arrayBuffer();
  const tx = db.transaction(["music"], "readwrite");
  tx.objectStore("music").put({ id: 1, name: file.name, data: buffer, type: file.type });
  musicName.textContent = file.name;
  const blob = new Blob([buffer], { type: file.type });
  musicPlayer.src = URL.createObjectURL(blob);
  musicPlayer.play().catch(() => {});
});

musicLoop.addEventListener("change", () => {
  musicPlayer.loop = musicLoop.checked;
});

function loadMusic() {
  const tx = db.transaction(["music"], "readonly");
  const store = tx.objectStore("music");
  const req = store.get(1);
  req.onsuccess = () => {
    const data = req.result;
    if (!data) return;
    const blob = new Blob([data.data], { type: data.type });
    musicPlayer.src = URL.createObjectURL(blob);
    musicName.textContent = data.name;
    musicPlayer.load();
  };
}

/* ========================== SOUND UPLOAD ========================== */
uploadInput.addEventListener("change", (e) => {
  for (const file of e.target.files) {
    saveSound(file);
  }
  uploadInput.value = "";
});

function saveSound(file) {
  const tx = db.transaction(["sounds"], "readonly");
  const store = tx.objectStore("sounds");
  const req = store.getAll();

  req.onsuccess = () => {
    const exists = req.result.some(
      sound => sound.name === file.name && sound.file.size === file.size
    );
    if (exists) {
      showToast(`"${file.name}" already exists`);
      return;
    }

    const writeTx = db.transaction(["sounds"], "readwrite");
    writeTx.objectStore("sounds").add({
      name: file.name,
      file: file,
      order: req.result.length
    }).onsuccess = (e) => {
      createSoundCard(file, e.target.result);
      updateEmptyState();
    };
  };
}

function loadSounds() {
  const tx = db.transaction(["sounds"], "readonly");
  const store = tx.objectStore("sounds");
  const req = store.getAll();

  req.onsuccess = () => {
    soundboard.innerHTML = "";
    req.result
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .forEach(s => {
        createSoundCard(s.file, s.id);
      });
    updateEmptyState();
  };
}

/* ========================== HELPERS ========================== */
function setPlay(btn) {
  btn.textContent = "▶ Play";
  btn.classList.remove("pause-state");
}

function setPause(btn) {
  btn.textContent = "⏸ Pause";
  btn.classList.add("pause-state");
}

function stopCurrentSound() {
  if (!currentAudio) return;
  currentAudio.pause();
  currentAudio.currentTime = 0;
  if (currentButton) setPlay(currentButton);
  currentAudio = null;
  currentButton = null;
  musicPlayer.volume = 1.0;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toast.hideTimer);
  toast.hideTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2000);
}

function showConfirm(message, onConfirm) {
  const modal = document.getElementById("confirmModal");
  document.getElementById("confirmText").textContent = message;
  modal.classList.add("show");
  document.getElementById("confirmCancel").onclick = () => {
    modal.classList.remove("show");
  };
  document.getElementById("confirmDelete").onclick = () => {
    modal.classList.remove("show");
    onConfirm();
  };
}

/* ========================== SOUND CARD ========================== */
function createSoundCard(file, id) {
  const url = URL.createObjectURL(file);
  const audio = new Audio(url);
  audio.preload = "auto";

  const card = document.createElement("div");
  card.className = "sound-card";
  card.draggable = true;
  card.dataset.id = id;

  card.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", id);
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", () => {
    card.classList.remove("dragging");
    saveOrder();
  });

  const title = document.createElement("div");
  title.className = "sound-name";
  title.textContent = file.name;

  const duration = document.createElement("div");
  duration.className = "sound-duration";
  audio.addEventListener("loadedmetadata", () => {
    const mins = Math.floor(audio.duration / 60);
    const secs = Math.floor(audio.duration % 60);
    duration.textContent = `${mins}:${secs.toString().padStart(2, "0")}`;
  });

  const row = document.createElement("div");
  row.className = "button-row";

  const playBtn = document.createElement("button");
  playBtn.className = "play-btn";
  playBtn.textContent = "▶ Play";
  playBtn.onclick = () => {
    if (audio.paused) {
      if (currentAudio && currentAudio !== audio) {
        stopCurrentSound();
      }
      audio.currentTime = 0;
      audio.play().then(() => {
        if (!musicPlayer.paused) musicPlayer.volume = 0.2;
        currentAudio = audio;
        currentButton = playBtn;
        setPause(playBtn);
      }).catch(err => {
        console.error("Playback failed:", err);
        showToast("Could not play audio");
      });
    } else {
      audio.pause();
      setPlay(playBtn);
      currentAudio = null;
      currentButton = null;
      musicPlayer.volume = 1.0;
    }
  };

  audio.addEventListener("ended", () => {
    setPlay(playBtn);
    if (currentAudio === audio) {
      currentAudio = null;
      currentButton = null;
    }
    musicPlayer.volume = 1.0;
  });

  const del = document.createElement("button");
  del.className = "delete-btn";
  del.textContent = "🗑 Delete";
  del.onclick = () => {
    showConfirm(`Delete "${file.name}"?`, () => {
      if (currentAudio === audio) stopCurrentSound();
      const tx = db.transaction(["sounds"], "readwrite");
      tx.objectStore("sounds").delete(id);
      audio.pause();
      URL.revokeObjectURL(url);
      card.remove();
      updateEmptyState();
      showToast("Sound deleted");
      saveOrder();
    });
  };

  row.appendChild(playBtn);
  row.appendChild(del);
  card.appendChild(title);
  card.appendChild(duration);
  card.appendChild(row);
  soundboard.appendChild(card);
}

/* ========================== DRAG & DROP REORDER ========================== */
soundboard.addEventListener("dragover", (e) => {
  e.preventDefault();
  const dragging = soundboard.querySelector(".dragging");
  const afterElement = getDragAfterElement(soundboard, e.clientY);
  if (dragging) {
    if (afterElement == null) {
      soundboard.appendChild(dragging);
    } else {
      soundboard.insertBefore(dragging, afterElement);
    }
  }
});

soundboard.addEventListener("drop", () => {
  const dragging = soundboard.querySelector(".dragging");
  if (dragging) {
    dragging.classList.remove("dragging");
    saveOrder();
  }
});

function getDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll(".sound-card:not(.dragging)")];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

/* ========================== SAVE ORDER ========================== */
function saveOrder() {
  const cards = [...soundboard.querySelectorAll(".sound-card")];
  const tx = db.transaction(["sounds"], "readwrite");
  const store = tx.objectStore("sounds");

  cards.forEach((card, index) => {
    const id = parseInt(card.dataset.id, 10);
    const req = store.get(id);
    req.onsuccess = () => {
      const sound = req.result;
      if (sound) {
        sound.order = index;
        store.put(sound);
      }
    };
  });
}

/* ========================== EMPTY STATE ========================== */
function updateEmptyState() {
  const emptyState = document.getElementById("emptyState");
  if (!emptyState) return;
  const cards = soundboard.querySelectorAll(".sound-card");
  emptyState.style.display = cards.length ? "none" : "flex";
}

/* ========================== DRAG & DROP UPLOAD ========================== */
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (uploadZone) {
    uploadZone.classList.add("drag-over");
  }
});

document.addEventListener("dragleave", (e) => {
  if (uploadZone && e.clientX === 0 && e.clientY === 0) {
    uploadZone.classList.remove("drag-over");
  }
});

document.addEventListener("drop", (e) => {
  e.preventDefault();
  if (uploadZone) {
    uploadZone.classList.remove("drag-over");
  }
  for (const file of e.dataTransfer.files) {
    if (file.type.startsWith("audio/")) {
      saveSound(file);
    }
  }
});

uploadBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  uploadInput.click();
});
