const PERSONAL_CATALOG_URL = 'personal-catalog.json';
const FALLBACK_VIDEO = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';

const fallbackCatalog = [
  {
    id: 'demo',
    title: 'Demo Yanime',
    originalTitle: 'Demo Yanime',
    cover: 'assets/yanime-logo.svg',
    banner: 'assets/yanime-logo.svg',
    year: 2026,
    status: 'Biblioteca personal',
    type: 'Serie TV',
    genres: ['Demo'],
    description: 'Ejemplo funcional. Cambia personal-catalog.json para poner tus propios episodios MP4 o HLS.',
    episodeList: [
      {
        id: 'demo-1',
        number: 1,
        title: 'Episodio demo',
        cover: 'assets/yanime-logo.svg',
        videoUrl: FALLBACK_VIDEO,
      },
    ],
  },
];

const state = {
  selectedAnime: null,
  heroAnime: null,
  modalAnime: null,
  episodes: [],
  currentEpisodeIndex: -1,
  allAnime: [],
};

let hlsPlayer = null;
let controlsTimer = null;
let progressSaveTimer = null;
let deferredInstallPrompt = null;
let touchStartY = 0;
let touchStartX = 0;

const els = {
  player: document.querySelector('#player'),
  trailerFrame: document.querySelector('#trailerFrame'),
  playerModal: document.querySelector('#playerModal'),
  swipeSurface: document.querySelector('#swipeSurface'),
  closePlayer: document.querySelector('#closePlayer'),
  playToggle: document.querySelector('#playToggle'),
  progressFill: document.querySelector('#progressFill'),
  seekToast: document.querySelector('#seekToast'),
  adOverlay: document.querySelector('#adOverlay'),
  searchForm: document.querySelector('#searchForm'),
  searchInput: document.querySelector('#searchInput'),
  reloadFeed: document.querySelector('#reloadFeed'),
  status: document.querySelector('#status'),
  dramaGrid: document.querySelector('#dramaGrid'),
  heroDrama: document.querySelector('#heroDrama'),
  heroTitle: document.querySelector('#heroTitle'),
  heroMeta: document.querySelector('#heroMeta'),
  heroPlay: document.querySelector('#heroPlay'),
  continueSection: document.querySelector('#continueSection'),
  continueCard: document.querySelector('#continueCard'),
  continueTitle: document.querySelector('#continueTitle'),
  continueMeta: document.querySelector('#continueMeta'),
  continueCover: document.querySelector('#continueCover'),
  clearProgress: document.querySelector('#clearProgress'),
  detailModal: document.querySelector('#detailModal'),
  closeModal: document.querySelector('#closeModal'),
  modalCloseIcon: document.querySelector('#modalCloseIcon'),
  modalCover: document.querySelector('#modalCover'),
  modalSource: document.querySelector('#modalSource'),
  modalTitle: document.querySelector('#modalTitle'),
  modalDescription: document.querySelector('#modalDescription'),
  modalEpisodes: document.querySelector('#modalEpisodes'),
  modalPlay: document.querySelector('#modalPlay'),
  episodeBadge: document.querySelector('#episodeBadge'),
  currentTitle: document.querySelector('#currentTitle'),
  currentMeta: document.querySelector('#currentMeta'),
  installAppBanner: document.querySelector('#installAppBanner'),
  installPwa: document.querySelector('#installPwa'),
  tabs: [...document.querySelectorAll('.tabs button')],
};

document.addEventListener('DOMContentLoaded', () => {
  els.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = els.searchInput.value.trim();
    query ? searchCatalog(query) : loadCatalog();
  });
  els.reloadFeed.addEventListener('click', loadCatalog);
  els.heroPlay.addEventListener('click', () => state.heroAnime && openAnimeModal(state.heroAnime));
  els.continueCard.addEventListener('click', resumeProgress);
  els.clearProgress.addEventListener('click', clearProgress);
  els.closeModal.addEventListener('click', closeAnimeModal);
  els.modalCloseIcon.addEventListener('click', closeAnimeModal);
  els.modalPlay.addEventListener('click', () => {
    if (state.modalAnime) {
      closeAnimeModal();
      startAnime(state.modalAnime);
    }
  });
  els.closePlayer.addEventListener('click', closePlayerModal);
  els.playToggle.addEventListener('click', togglePlay);
  els.player.addEventListener('ended', playNextEpisode);
  els.player.addEventListener('timeupdate', updateProgress);
  els.player.addEventListener('play', () => {
    els.playToggle.textContent = 'II';
    scheduleControlsHide();
  });
  els.player.addEventListener('pause', () => {
    els.playToggle.textContent = '>';
    showControls(false);
  });
  els.swipeSurface.addEventListener('touchstart', handleTouchStart, { passive: true });
  els.swipeSurface.addEventListener('touchend', handleTouchEnd, { passive: true });
  els.swipeSurface.addEventListener('click', toggleControls);
  els.tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      els.tabs.forEach((item) => item.classList.remove('active'));
      tab.classList.add('active');
      index === els.tabs.length - 1 ? renderSavedList() : loadCatalog();
    });
  });
  els.installPwa.addEventListener('click', installPwa);
  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', hideInstallBanner);
  window.addEventListener('keydown', handleKeyboard);
  updateInstallBanner();
  loadCatalog();
});

async function loadCatalog() {
  setStatus('Cargando biblioteca personal...');
  els.searchInput.value = '';
  try {
    const response = await fetch(`${PERSONAL_CATALOG_URL}?v=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = await response.json();
    showCatalog(normalizeCatalog(Array.isArray(payload) ? payload : payload.items || payload.anime || []));
    setStatus(`${state.allAnime.length} titulos cargados desde personal-catalog.json.`);
  } catch (error) {
    showCatalog(fallbackCatalog);
    setStatus('Usando demo local. Edita personal-catalog.json para poner tus episodios.');
  }
}

function normalizeCatalog(items) {
  return items.map((item, index) => {
    const episodes = Array.isArray(item.episodes) ? item.episodes.map((episode, epIndex) => ({
      id: episode.id || `ep-${epIndex + 1}`,
      number: Number(episode.number || episode.episode || epIndex + 1),
      title: episode.title || `Episodio ${epIndex + 1}`,
      cover: episode.cover || item.cover || item.poster || 'assets/yanime-logo.svg',
      videoUrl: episode.videoUrl || episode.video_url || episode.url || episode.src || '',
      providerId: episode.providerId || episode.provider_id || episode.episodeId || episode.episode_id || '',
    })).filter((episode) => episode.videoUrl || episode.providerId) : [];

    return {
      id: item.id || `anime-${index + 1}`,
      title: item.title || 'Anime personal',
      originalTitle: item.originalTitle || item.original_title || item.title || '',
      cover: item.cover || item.poster || 'assets/yanime-logo.svg',
      banner: item.banner || item.backdrop || item.cover || item.poster || 'assets/yanime-logo.svg',
      year: item.year || '',
      status: item.status || 'Biblioteca personal',
      type: item.type || 'Serie TV',
      genres: item.genres || [],
      description: item.description || item.synopsis || 'Contenido de tu biblioteca personal.',
      trailerUrl: item.trailerUrl || item.trailer_url || '',
      siteUrl: item.siteUrl || item.site_url || '',
      episodes: item.totalEpisodes || item.total_episodes || episodes.length || 0,
      episodeList: episodes,
      providerId: item.providerId || item.provider_id || item.externalId || item.external_id || '',
      searchTitle: item.searchTitle || item.search_title || item.title || '',
    };
  });
}

function showCatalog(items) {
  state.allAnime = items;
  renderAnime(items);
  renderHero(items[0]);
  renderContinueWatching();
}

function searchCatalog(query) {
  const needle = normalizeText(query);
  const results = state.allAnime.filter((anime) => normalizeText(`${anime.title} ${anime.originalTitle} ${anime.genres.join(' ')}`).includes(needle));
  renderAnime(results);
  renderHero(results[0]);
  setStatus(results.length ? `${results.length} resultados.` : 'No encontre resultados.');
}

function renderAnime(items) {
  els.dramaGrid.innerHTML = '';
  items.forEach((anime) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'drama-card';
    card.innerHTML = `
      <img src="${escapeAttr(anime.cover)}" alt="">
      <div>
        <strong>${escapeHtml(anime.title)}</strong>
        <span>${escapeHtml(metaLine(anime))}</span>
      </div>
    `;
    card.addEventListener('click', () => openAnimeModal(anime));
    els.dramaGrid.appendChild(card);
  });
}

function renderHero(anime) {
  if (!anime) {
    els.heroDrama.hidden = true;
    return;
  }
  state.heroAnime = anime;
  els.heroDrama.hidden = false;
  els.heroDrama.style.backgroundImage = `linear-gradient(90deg, rgba(3, 6, 17, 0.94), rgba(3, 6, 17, 0.38)), url("${anime.banner || anime.cover}")`;
  els.heroTitle.textContent = anime.title;
  els.heroMeta.textContent = metaLine(anime);
}

function openAnimeModal(anime) {
  state.modalAnime = anime;
  els.modalCover.src = anime.cover || 'assets/yanime-logo.svg';
  els.modalSource.textContent = `${anime.type} · ${anime.status}`;
  els.modalTitle.textContent = anime.title;
  els.modalDescription.textContent = anime.description;
  els.modalEpisodes.textContent = anime.episodes || '?';
  els.modalPlay.textContent = anime.episodeList.length ? 'Ver episodio 1' : anime.trailerUrl ? 'Ver trailer' : 'Abrir ficha';
  els.detailModal.hidden = false;
  document.body.classList.add('modal-open');
}

function closeAnimeModal() {
  els.detailModal.hidden = true;
  document.body.classList.remove('modal-open');
}

async function startAnime(anime) {
  state.selectedAnime = anime;
  state.episodes = anime.episodeList || [];
  state.currentEpisodeIndex = 0;
  saveToList(anime);
  openPlayerModal();

  if (!state.episodes.length) {
    const providerEpisodes = await loadProviderEpisodes(anime);
    if (providerEpisodes.length) {
      state.episodes = providerEpisodes;
      state.selectedAnime.episodeList = providerEpisodes;
    }
  }

  if (state.episodes.length) {
    playEpisodeAt(0);
    return;
  }
  if (anime.trailerUrl) {
    showTrailer(anime.trailerUrl);
    return;
  }
  showFallbackPoster(anime);
  if (anime.siteUrl) {
    window.open(anime.siteUrl, '_blank', 'noopener,noreferrer');
  }
}

async function loadProviderEpisodes(anime) {
  const provider = window.YanimeProvider;
  if (!provider?.enabled || typeof provider.searchEpisodes !== 'function') {
    return [];
  }

  try {
    setStatus('Cargando episodios desde proveedor...');
    const episodes = await provider.searchEpisodes(anime);
    return normalizeProviderEpisodes(episodes, anime);
  } catch (error) {
    console.warn('YanimeProvider searchEpisodes fallo:', error);
    setStatus('El proveedor no entrego episodios.');
    return [];
  }
}

function normalizeProviderEpisodes(episodes, anime) {
  if (!Array.isArray(episodes)) {
    return [];
  }
  return episodes.map((episode, index) => ({
    id: episode.id || episode.providerId || `provider-ep-${index + 1}`,
    providerId: episode.providerId || episode.provider_id || episode.id || '',
    number: Number(episode.number || episode.episode || index + 1),
    title: episode.title || `Episodio ${index + 1}`,
    cover: episode.cover || episode.image || anime.cover || 'assets/yanime-logo.svg',
    videoUrl: episode.videoUrl || episode.video_url || episode.url || episode.src || '',
  })).filter((episode) => episode.videoUrl || episode.providerId);
}

async function playEpisodeAt(index, resumeTime = 0) {
  const episode = state.episodes[index];
  if (!episode) {
    setStatus('No hay mas episodios.');
    return;
  }
  state.currentEpisodeIndex = index;
  els.trailerFrame.src = '';
  els.trailerFrame.hidden = true;
  els.player.hidden = false;
  els.player.poster = episode.cover || state.selectedAnime.cover || '';

  const resolvedEpisode = await resolveProviderEpisode(episode);
  if (!resolvedEpisode.videoUrl) {
    setStatus('No hay videoUrl para este episodio.');
    return;
  }
  setVideoSource(resolvedEpisode.videoUrl);

  els.episodeBadge.textContent = `Ep ${episode.number} de ${state.episodes.length}`;
  els.currentTitle.textContent = state.selectedAnime.title;
  els.currentMeta.textContent = episode.title;
  setStatus(`Reproduciendo episodio ${episode.number}.`);

  const applyResume = () => {
    if (resumeTime > 0 && Number.isFinite(els.player.duration)) {
      els.player.currentTime = Math.min(resumeTime, Math.max(0, els.player.duration - 1));
    }
    els.player.removeEventListener('loadedmetadata', applyResume);
  };
  els.player.addEventListener('loadedmetadata', applyResume);
  els.player.play().catch(() => {});
  saveProgress();
}

async function resolveProviderEpisode(episode) {
  if (episode.videoUrl) {
    return episode;
  }

  const provider = window.YanimeProvider;
  if (!provider?.enabled || typeof provider.resolveEpisode !== 'function') {
    return episode;
  }

  try {
    setStatus(`Resolviendo episodio ${episode.number}...`);
    const resolved = await provider.resolveEpisode(episode, state.selectedAnime);
    const normalized = {
      ...episode,
      ...resolved,
      videoUrl: resolved?.videoUrl || resolved?.video_url || resolved?.url || resolved?.src || '',
    };
    state.episodes[state.currentEpisodeIndex] = normalized;
    return normalized;
  } catch (error) {
    console.warn('YanimeProvider resolveEpisode fallo:', error);
    return episode;
  }
}

function setVideoSource(source) {
  if (hlsPlayer) {
    hlsPlayer.destroy();
    hlsPlayer = null;
  }
  if ((/\.m3u8(\?|$)/i.test(source) || source.includes('/hls')) && window.Hls?.isSupported()) {
    hlsPlayer = new window.Hls();
    hlsPlayer.loadSource(source);
    hlsPlayer.attachMedia(els.player);
    return;
  }
  els.player.src = source;
}

function showTrailer(url) {
  els.player.pause();
  els.player.hidden = true;
  els.trailerFrame.hidden = false;
  els.trailerFrame.src = normalizeTrailerUrl(url);
  els.episodeBadge.textContent = 'Trailer';
  els.currentTitle.textContent = state.selectedAnime.title;
  els.currentMeta.textContent = 'Trailer disponible.';
}

function showFallbackPoster(anime) {
  els.trailerFrame.src = '';
  els.trailerFrame.hidden = true;
  els.player.hidden = false;
  els.player.poster = anime.cover || 'assets/yanime-logo.svg';
  setVideoSource(FALLBACK_VIDEO);
  els.currentTitle.textContent = anime.title;
  els.currentMeta.textContent = 'No hay episodio cargado para este titulo.';
}

function playNextEpisode() {
  if (state.episodes[state.currentEpisodeIndex + 1]) {
    playEpisodeAt(state.currentEpisodeIndex + 1);
    return;
  }
  setStatus('Terminaste los episodios cargados.');
}

function playPreviousEpisode() {
  if (state.currentEpisodeIndex > 0) {
    playEpisodeAt(state.currentEpisodeIndex - 1);
  }
}

function openPlayerModal() {
  els.playerModal.hidden = false;
  document.body.classList.add('modal-open');
  showControls();
}

function closePlayerModal() {
  els.playerModal.hidden = true;
  document.body.classList.remove('modal-open');
  els.player.pause();
  els.trailerFrame.src = '';
  saveProgress();
}

function saveProgress() {
  if (!state.selectedAnime) return;
  localStorage.setItem('yanimeContinueWatching', JSON.stringify({
    anime: state.selectedAnime,
    episodeIndex: state.currentEpisodeIndex,
    episodeNumber: state.episodes[state.currentEpisodeIndex]?.number || 1,
    currentTime: Math.floor(els.player.currentTime || 0),
    duration: Math.floor(els.player.duration || 0),
  }));
  renderContinueWatching();
}

function getSavedProgress() {
  try {
    return JSON.parse(localStorage.getItem('yanimeContinueWatching') || 'null');
  } catch {
    return null;
  }
}

function resumeProgress() {
  const progress = getSavedProgress();
  if (!progress?.anime) return;
  state.selectedAnime = progress.anime;
  state.episodes = progress.anime.episodeList || [];
  openPlayerModal();
  playEpisodeAt(Number(progress.episodeIndex || 0), Number(progress.currentTime || 0));
}

function renderContinueWatching() {
  const progress = getSavedProgress();
  if (!progress?.anime) {
    els.continueSection.hidden = true;
    return;
  }
  els.continueSection.hidden = false;
  els.continueCover.src = progress.anime.cover || 'assets/yanime-logo.svg';
  els.continueTitle.textContent = progress.anime.title || 'Yanime';
  els.continueMeta.textContent = `Ep ${progress.episodeNumber || 1} guardado`;
  els.continueCard.style.setProperty('--progress', '100%');
}

function clearProgress(event) {
  event.stopPropagation();
  localStorage.removeItem('yanimeContinueWatching');
  renderContinueWatching();
}

function saveToList(anime) {
  const list = getSavedAnime().filter((item) => item.id !== anime.id);
  list.unshift(anime);
  localStorage.setItem('yanimeSavedAnime', JSON.stringify(list.slice(0, 40)));
}

function getSavedAnime() {
  try {
    return JSON.parse(localStorage.getItem('yanimeSavedAnime') || '[]');
  } catch {
    return [];
  }
}

function renderSavedList() {
  showCatalog(getSavedAnime());
  setStatus(state.allAnime.length ? `${state.allAnime.length} animes en tu lista.` : 'Tu lista esta vacia.');
}

function updateProgress() {
  if (!Number.isFinite(els.player.duration) || els.player.duration <= 0) {
    els.progressFill.style.width = '0%';
    return;
  }
  els.progressFill.style.width = `${(els.player.currentTime / els.player.duration) * 100}%`;
  if (!progressSaveTimer) {
    progressSaveTimer = setTimeout(() => {
      progressSaveTimer = null;
      saveProgress();
    }, 2500);
  }
}

function togglePlay() {
  if (!els.trailerFrame.hidden) return;
  els.player.paused ? els.player.play().catch(() => {}) : els.player.pause();
}

function toggleControls(event) {
  if (event?.target?.closest('button, iframe')) return;
  els.swipeSurface.classList.toggle('controls-visible');
}

function showControls(autoHide = true) {
  els.swipeSurface.classList.add('controls-visible');
  clearTimeout(controlsTimer);
  if (autoHide) {
    scheduleControlsHide();
  }
}

function scheduleControlsHide() {
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(() => {
    if (!els.player.paused && els.adOverlay.hidden) {
      els.swipeSurface.classList.remove('controls-visible');
    }
  }, 2600);
}

function handleTouchStart(event) {
  const touch = event.changedTouches[0];
  touchStartY = touch.clientY;
  touchStartX = touch.clientX;
}

function handleTouchEnd(event) {
  const touch = event.changedTouches[0];
  const deltaY = touch.clientY - touchStartY;
  const deltaX = touch.clientX - touchStartX;
  if (Math.abs(deltaY) < 70 || Math.abs(deltaY) < Math.abs(deltaX)) return;
  deltaY < 0 ? playNextEpisode() : playPreviousEpisode();
}

function handleKeyboard(event) {
  if (els.playerModal.hidden) return;
  if (event.key === 'Escape') closePlayerModal();
  if (event.key === 'ArrowDown') playNextEpisode();
  if (event.key === 'ArrowUp') playPreviousEpisode();
}

function handleBeforeInstallPrompt(event) {
  event.preventDefault();
  deferredInstallPrompt = event;
  els.installAppBanner.hidden = false;
}

async function installPwa() {
  if (!deferredInstallPrompt) {
    els.installPwa.textContent = 'Usa el menu del navegador';
    setTimeout(() => {
      els.installPwa.textContent = 'Instalar aplicacion';
    }, 2200);
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice.catch(() => null);
  deferredInstallPrompt = null;
}

function updateInstallBanner() {
  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
    hideInstallBanner();
    return;
  }
  els.installAppBanner.hidden = false;
}

function hideInstallBanner() {
  els.installAppBanner.hidden = true;
}

function metaLine(anime) {
  return [anime.type, anime.year, anime.episodes ? `${anime.episodes} eps` : ''].filter(Boolean).join(' · ');
}

function normalizeTrailerUrl(url) {
  const value = String(url || '').replace('http://', 'https://');
  if (value.includes('youtube.com/embed/')) return value;
  const videoId = value.match(/[?&]v=([^&]+)/)?.[1] || value.match(/youtu\.be\/([^?]+)/)?.[1];
  return videoId ? `https://www.youtube.com/embed/${videoId}` : value;
}

function normalizeText(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function setStatus(message) {
  els.status.textContent = message;
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[char]));
}

function escapeAttr(value) {
  return escapeHtml(value || 'assets/yanime-logo.svg');
}
