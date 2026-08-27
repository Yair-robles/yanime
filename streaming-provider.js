/*
  Yanime streaming provider hook - CONSUMET (GOGOANIME)
  
  Este archivo conecta Yanime con la API de Consumet para obtener
  episodios y streams de Gogoanime (anime en español disponible).
  
  Características:
  - Búsqueda automática de animes en Gogoanime
  - Carga de episodios completos
  - Resolución de streams .m3u8 (HLS)
  - Soporte para subtítulos
  - Múltiples calidades (1080p, 720p, 480p)
  - Fallback a otros proveedores
  - Compatible con la estructura de Yanime (providerId)
*/

// ============================================
// CONFIGURACIÓN
// ============================================

const CONSUMET_API_BASE = 'https://api.consumet.org';
// Alternativas si la principal falla:
// const CONSUMET_API_BASE = 'https://consumet-api.vercel.app';
// const CONSUMET_API_BASE = 'https://consumet-api.onrender.com';

// Proveedores soportados (para fallback)
const PROVIDERS = ['gogoanime', 'zoro', 'animepahe', 'animeflv'];

// ============================================
// FUNCIONES PRINCIPALES
// ============================================

/**
 * Busca un anime en Gogoanime por título
 */
async function searchGogoanime(title) {
    try {
        const response = await fetch(
            `${CONSUMET_API_BASE}/anime/gogoanime/${encodeURIComponent(title)}`,
            { 
                headers: { 
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                }
            }
        );
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        return data.results || [];
    } catch (error) {
        console.error('Error buscando en Gogoanime:', error);
        return [];
    }
}

/**
 * Obtiene lista de episodios de un anime desde Gogoanime
 */
async function getGogoanimeEpisodes(animeId) {
    try {
        const response = await fetch(
            `${CONSUMET_API_BASE}/anime/gogoanime/info/${encodeURIComponent(animeId)}`,
            { 
                headers: { 
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                }
            }
        );
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        return data.episodes || [];
    } catch (error) {
        console.error('Error obteniendo episodios de Gogoanime:', error);
        return [];
    }
}

/**
 * Obtiene el enlace de video .m3u8 para un episodio específico
 */
async function getGogoanimeStream(episodeId) {
    try {
        const response = await fetch(
            `${CONSUMET_API_BASE}/anime/gogoanime/watch/${encodeURIComponent(episodeId)}`,
            { 
                headers: { 
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                }
            }
        );
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        // Los enlaces vienen en data.sources
        const sources = data.sources || [];
        
        // Priorizar calidad: 1080p > 720p > 480p > 360p > cualquier otra
        const qualityOrder = ['1080p', '720p', '480p', '360p'];
        let bestSource = null;
        
        for (const quality of qualityOrder) {
            bestSource = sources.find(s => s.quality === quality);
            if (bestSource) break;
        }
        
        // Si no encuentra por calidad, toma el primero
        if (!bestSource && sources.length > 0) {
            bestSource = sources[0];
        }
        
        return {
            url: bestSource?.url || '',
            subtitles: data.subtitles || [],
            quality: bestSource?.quality || 'unknown',
            headers: data.headers || {},
            sources: sources // Guardamos todas las fuentes para fallback
        };
    } catch (error) {
        console.error('Error obteniendo stream:', error);
        return { 
            url: '', 
            subtitles: [], 
            quality: 'unknown',
            headers: {},
            sources: []
        };
    }
}

/**
 * Busca en múltiples proveedores (fallback)
 */
async function searchAllProviders(title) {
    const results = [];
    
    for (const provider of PROVIDERS) {
        try {
            const response = await fetch(
                `${CONSUMET_API_BASE}/anime/${provider}/${encodeURIComponent(title)}`,
                { headers: { Accept: 'application/json' } }
            );
            
            if (response.ok) {
                const data = await response.json();
                if (data.results && data.results.length > 0) {
                    results.push({
                        provider,
                        results: data.results,
                        animeId: data.results[0].id
                    });
                }
            }
        } catch (error) {
            console.error(`Error en proveedor ${provider}:`, error);
        }
    }
    
    return results;
}

/**
 * Obtiene episodios de un proveedor específico
 */
async function getProviderEpisodes(provider, animeId) {
    try {
        const response = await fetch(
            `${CONSUMET_API_BASE}/anime/${provider}/info/${encodeURIComponent(animeId)}`,
            { headers: { Accept: 'application/json' } }
        );
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        return data.episodes || [];
    } catch (error) {
        console.error(`Error obteniendo episodios de ${provider}:`, error);
        return [];
    }
}

/**
 * Obtiene stream de un proveedor específico
 */
async function getProviderStream(provider, episodeId) {
    try {
        const response = await fetch(
            `${CONSUMET_API_BASE}/anime/${provider}/watch/${encodeURIComponent(episodeId)}`,
            { headers: { Accept: 'application/json' } }
        );
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        const sources = data.sources || [];
        
        // Buscar mejor calidad
        const qualityOrder = ['1080p', '720p', '480p', '360p'];
        let bestSource = null;
        
        for (const quality of qualityOrder) {
            bestSource = sources.find(s => s.quality === quality);
            if (bestSource) break;
        }
        
        if (!bestSource && sources.length > 0) {
            bestSource = sources[0];
        }
        
        return {
            url: bestSource?.url || '',
            subtitles: data.subtitles || [],
            quality: bestSource?.quality || 'unknown'
        };
    } catch (error) {
        console.error(`Error obteniendo stream de ${provider}:`, error);
        return { url: '', subtitles: [], quality: 'unknown' };
    }
}

// ============================================
// NORMALIZADORES DE DATOS (CORREGIDOS)
// ============================================

/**
 * Normaliza episodios al formato que espera Yanime
 * ⚠️ CRUCIAL: Usa providerId en lugar de episodeId
 */
function normalizeEpisodes(episodes, anime) {
    return episodes.map((ep) => ({
        id: ep.id || `ep-${ep.number}`,
        providerId: ep.id, // 👈 ESTO ES LO QUE ESPERA YANIME
        number: ep.number || 0,
        title: ep.title || `Episodio ${ep.number}`,
        cover: ep.image || anime?.cover || '',
        videoUrl: '', // Se resolverá después
        isFiller: ep.isFiller || false,
    }));
}

/**
 * Normaliza un stream para reproducción
 */
function normalizeStream(streamData) {
    return {
        url: streamData.url || '',
        subtitles: streamData.subtitles || [],
        quality: streamData.quality || 'unknown',
        headers: streamData.headers || {}
    };
}

// ============================================
// PROVIDER PRINCIPAL DE YANIME (CORREGIDO)
// ============================================

window.YanimeProvider = {
    enabled: true,
    
    /**
     * Busca y devuelve episodios de un anime
     * @param {Object} anime - El anime del cual buscar episodios
     * @returns {Array} Lista de episodios
     */
    async searchEpisodes(anime) {
        console.log(`🔍 Buscando episodios para: ${anime.title}`);
        
        // Si ya tiene gogoanimeId, usarlo directamente
        if (anime.gogoanimeId) {
            console.log(`✅ Usando Gogoanime ID: ${anime.gogoanimeId}`);
            const episodes = await getGogoanimeEpisodes(anime.gogoanimeId);
            if (episodes && episodes.length > 0) {
                return normalizeEpisodes(episodes, anime);
            }
        }
        
        // Si no tiene ID, buscar por título
        const searchTitle = anime.searchTitle || anime.title;
        console.log(`🔎 Buscando "${searchTitle}" en Gogoanime...`);
        
        // Buscar en Gogoanime primero
        const results = await searchGogoanime(searchTitle);
        
        if (results && results.length > 0) {
            const found = results[0];
            console.log(`✅ Encontrado: ${found.title} (ID: ${found.id})`);
            
            // Guardar el ID para futuras búsquedas
            if (anime.gogoanimeId === undefined) {
                anime.gogoanimeId = found.id;
            }
            
            const episodes = await getGogoanimeEpisodes(found.id);
            if (episodes && episodes.length > 0) {
                return normalizeEpisodes(episodes, anime);
            }
        }
        
        // Fallback: buscar en otros proveedores
        console.log(`🔄 Buscando en otros proveedores...`);
        const allResults = await searchAllProviders(searchTitle);
        
        for (const result of allResults) {
            if (result.animeId) {
                const episodes = await getProviderEpisodes(result.provider, result.animeId);
                if (episodes && episodes.length > 0) {
                    console.log(`✅ Encontrado en ${result.provider}: ${episodes.length} episodios`);
                    return normalizeEpisodes(episodes, anime);
                }
            }
        }
        
        console.warn(`⚠️ No se encontraron episodios para: ${anime.title}`);
        return [];
    },
    
    /**
     * Resuelve la URL de video para un episodio
     * @param {Object} episode - El episodio a resolver
     * @param {Object} anime - El anime al que pertenece el episodio
     * @returns {Object} Episodio con videoUrl
     */
    async resolveEpisode(episode, anime) {
        console.log(`🎬 Resolviendo episodio ${episode.number} de: ${anime?.title || 'Desconocido'}`);
        
        // Si ya tiene videoUrl, devolverlo
        if (episode.videoUrl) {
            console.log(`✅ Episodio ya tiene URL: ${episode.videoUrl}`);
            return episode;
        }
        
        // 👇 CORREGIDO: Usar providerId en lugar de episodeId
        if (episode.providerId) {
            console.log(`📡 Obteniendo stream para: ${episode.providerId}`);
            
            // Intentar con Gogoanime
            let stream = await getGogoanimeStream(episode.providerId);
            
            // Si falla, intentar con otros proveedores
            if (!stream.url) {
                console.log(`🔄 Intentando con otros proveedores...`);
                
                for (const provider of PROVIDERS.slice(1)) {
                    if (provider !== 'gogoanime') {
                        const providerStream = await getProviderStream(provider, episode.providerId);
                        if (providerStream.url) {
                            stream = providerStream;
                            console.log(`✅ Stream encontrado en ${provider}`);
                            break;
                        }
                    }
                }
            }
            
            // Si aún no hay URL, intentar con el ID del anime + número de episodio
            if (!stream.url && anime?.gogoanimeId) {
                console.log(`🔄 Intentando construir URL manual...`);
                const possibleId = `${anime.gogoanimeId}-episode-${episode.number}`;
                const manualStream = await getGogoanimeStream(possibleId);
                if (manualStream.url) {
                    stream = manualStream;
                    console.log(`✅ Stream encontrado con ID: ${possibleId}`);
                }
            }
            
            // 👇 CORREGIDO: Devolver episodio completo con videoUrl
            if (stream.url) {
                console.log(`✅ Stream resuelto: ${stream.quality} - ${stream.url}`);
                return {
                    ...episode,
                    videoUrl: stream.url,
                    subtitles: stream.subtitles,
                    quality: stream.quality
                };
            }
        }
        
        console.warn(`⚠️ No se pudo resolver el episodio ${episode.number}`);
        return episode;
    },
    
    /**
     * Busca y resuelve episodios en un solo paso
     * @param {Object} anime - El anime a buscar
     * @param {number} maxEpisodes - Máximo de episodios a resolver
     * @returns {Array} Episodios resueltos
     */
    async searchAndResolve(anime, maxEpisodes = 10) {
        const episodes = await this.searchEpisodes(anime);
        
        // Resolver solo los primeros maxEpisodes
        const toResolve = episodes.slice(0, maxEpisodes);
        const resolved = [];
        
        for (const episode of toResolve) {
            const resolvedEp = await this.resolveEpisode(episode, anime);
            resolved.push(resolvedEp);
        }
        
        return resolved;
    },
    
    /**
     * Verifica si un anime está disponible en Gogoanime
     */
    async isAvailable(anime) {
        if (anime.gogoanimeId) {
            return true;
        }
        
        const searchTitle = anime.searchTitle || anime.title;
        const results = await searchGogoanime(searchTitle);
        return results && results.length > 0;
    },
    
    /**
     * Obtiene el ID de Gogoanime para un anime
     */
    async getGogoanimeId(anime) {
        if (anime.gogoanimeId) {
            return anime.gogoanimeId;
        }
        
        const searchTitle = anime.searchTitle || anime.title;
        const results = await searchGogoanime(searchTitle);
        
        if (results && results.length > 0) {
            return results[0].id;
        }
        
        return null;
    }
};

// ============================================
// EXPORTAR (para módulos)
// ============================================

// Si se usa como módulo ES6
if (typeof module !== 'undefined' && module.exports) {
    module.exports = window.YanimeProvider;
}

// ============================================
// TEST / DEBUG
// ============================================

console.log('🚀 Yanime Provider cargado correctamente');
console.log(`📡 API Base: ${CONSUMET_API_BASE}`);
console.log(`🔧 Proveedores: ${PROVIDERS.join(', ')}`);
console.log('💡 Estructura de episodios: { providerId, number, title, cover, videoUrl }');

// Para pruebas en consola
window.__testYanimeProvider = async (title) => {
    const anime = { title, searchTitle: title };
    const episodes = await window.YanimeProvider.searchEpisodes(anime);
    console.log(`📊 Encontrados ${episodes.length} episodios para "${title}"`);
    
    if (episodes.length > 0) {
        console.log('📝 Primer episodio:', episodes[0]);
        const resolved = await window.YanimeProvider.resolveEpisode(episodes[0], anime);
        console.log(`🎬 Episodio 1 resuelto:`, resolved.videoUrl ? '✅ OK' : '❌ FALLÓ');
        if (resolved.videoUrl) {
            console.log(`🔗 URL: ${resolved.videoUrl}`);
        }
    }
    
    return episodes;
};

console.log('💡 Para probar: __testYanimeProvider("One Piece")');