# Yanime

PWA estatica de descubrimiento de anime basada en la interfaz de Yadrama.

## API elegida

Yanime usa AniList como API principal:

```text
https://graphql.anilist.co
```

Motivo: es gratis, publica, no requiere API key para lectura y expone busqueda, tendencias, popularidad, posters, generos, score, episodios declarados y trailers cuando existen.

Kitsu queda como respaldo REST porque usa peticiones GET sencillas y CORS abierto:

```text
https://kitsu.io/api/edge
```

Jikan queda como tercer respaldo:

```text
https://api.jikan.moe/v4
```

Jikan puede responder `504` de forma intermitente y su API publica fue anunciada para discontinuacion el 1 de octubre de 2026, por eso ya no es la fuente principal.

Si las APIs externas fallan, Yanime muestra un catalogo local de emergencia para no quedar vacio.

## Importante

Jikan entrega metadata y trailers/promos, no episodios completos. Para reproducir anime completo necesitas un proveedor legal con licencia o un backend propio autorizado.

## Ejecutar local

Con XAMPP:

```text
http://localhost/yanime/
```

O con cualquier servidor estatico:

```text
npx http-server . -p 8091
```

## Subir gratis

Puedes subir esta carpeta completa a Cloudflare Pages, Netlify, Vercel o GitHub Pages. No necesita PHP, base de datos ni variables de entorno.

## Subir por FTP

El archivo `ftp-config.json` ya trae host, usuario, puerto y carpeta remota:

```text
ftpupload.net
if0_42768011
/htdocs
```

Para subir Yanime por FTP ejecuta en PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy-ftp.ps1
```

El script pide la contraseña al momento de subirla para no guardarla dentro del proyecto ni publicarla por accidente.

## Archivos principales

- `index.html`: estructura de la app.
- `styles.css`: estilos responsive.
- `app.js`: biblioteca personal, conexion a AniList, respaldo Kitsu/Jikan, catalogo local de emergencia, busqueda, detalle, trailers y lista local.
- `streaming-provider.js`: enchufe para que conectes tu propia API sin tocar `app.js`.
- `personal-catalog.json`: tu biblioteca privada con episodios reproducibles en MP4 o HLS `.m3u8`.
- `personal-catalog.example.json`: plantilla para crear mas titulos.
- `personal-catalog.local.example.json`: plantilla para reproducir archivos dentro de la carpeta `videos/`.
- `manifest.webmanifest` y `service-worker.js`: instalacion PWA.
- `ftp-config.json` y `deploy-ftp.ps1`: despliegue por FTP.

## Biblioteca personal

Yanime puede reproducir tus propios episodios desde `personal-catalog.json`.

Formato minimo:

```json
{
  "items": [
    {
      "title": "Mi Anime",
      "cover": "https://tusitio.com/poster.jpg",
      "episodes": [
        {
          "number": 1,
          "title": "Episodio 1",
          "videoUrl": "https://tusitio.com/video/episodio-1.mp4"
        }
      ]
    }
  ]
}
```

Tambien acepta streams HLS `.m3u8`.

## Conectar tu API

Edita `streaming-provider.js`. La app ya lo carga antes de `app.js`.

Tu proveedor debe devolver episodios con este formato:

```js
[
  { id: "ep-1", number: 1, title: "Episodio 1", videoUrl: "https://..." }
]
```

Si primero necesitas resolver el video al dar play, devuelve episodios con `providerId` y completa `resolveEpisode`.

Para archivos locales del mismo hosting, sube tus videos a `videos/` y usa:

```json
{
  "number": 1,
  "title": "Episodio 1",
  "videoUrl": "videos/episodio-1.mp4"
}
```
