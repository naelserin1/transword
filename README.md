<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-white.svg">
  <img src="assets/logo-black.svg" width="88" height="88" alt="TransWord">
</picture>

# TransWord

**Seleccioná una palabra y leé la traducción dentro de su frase, sin cambiar de pestaña.**

Hecha para leer cursos de ciberseguridad en inglés (HackTheBox, TryHackMe, documentación) sin tener el traductor abierto al lado.

[![Versión](https://img.shields.io/github/v/release/naelserin1/transword?style=flat-square&label=versi%C3%B3n&color=0a0a0a)](https://github.com/naelserin1/transword/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-0a0a0a?style=flat-square)](LICENSE)
![Chrome · Edge · Brave](https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Brave-✓-0a0a0a?style=flat-square)
![Firefox · LibreWolf](https://img.shields.io/badge/Firefox%20·%20LibreWolf-✓-0a0a0a?style=flat-square)

[**Descargar para Chrome**](https://github.com/naelserin1/transword/releases/latest/download/TransWord-chrome.zip) · [**Descargar para Firefox**](https://github.com/naelserin1/transword/releases/latest/download/transword-firefox.xpi) · [Página](https://naelserin1.github.io/transword/)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/capturas/1-dark.png">
  <img src="assets/capturas/1.png" width="860" alt="TransWord traduciendo la palabra went dentro de su frase">
</picture>

</div>

## Qué hace

| | |
|---|---|
| **Traduce en contexto** | Manda la oración entera y te muestra cómo se tradujo justo esa palabra ahí. *went* en "then went for a public exploit" → **buscamos**, no "fue". |
| **Explica la jerga de hacking** | 101 términos que en ciberseguridad se dicen en inglés (*payload*, *reverse shell*, *foothold*, *privilege escalation*…) con una explicación corta en español. |
| **Verbos conjugados** | Te dice el tiempo y la forma normal: *went* → pasado de **go**. |
| **7 idiomas** | Inglés, español, francés, italiano, japonés (con lectura en letras latinas), alemán y portugués. Detecta el idioma solo. |
| **Modo minimalista** | Solo la traducción, en una esquina. |
| **Últimas palabras** | Lista de lo que buscaste, guardada solo en tu navegador. |
| **Claro y oscuro** | Blanco y negro, sigue el tema de tu sistema. |

<table>
  <tr>
    <td width="50%"><img src="assets/capturas/2-dark.png" alt="Término de hacking explicado"></td>
    <td width="50%"><img src="assets/capturas/4.png" alt="Ajustes y últimas palabras"></td>
  </tr>
  <tr>
    <td align="center"><sub>Términos de hacking</sub></td>
    <td align="center"><sub>Idiomas y últimas palabras</sub></td>
  </tr>
</table>

## Instalar

### Chrome, Edge, Brave u Opera

1. Descargá **[TransWord-chrome.zip](https://github.com/naelserin1/transword/releases/latest/download/TransWord-chrome.zip)** y descomprimilo. Queda una carpeta `TransWord`.
2. Guardá esa carpeta en un lugar fijo (por ejemplo, Documentos). Si la borrás, la extensión deja de andar.
3. Abrí `chrome://extensions` (en Edge: `edge://extensions`) y activá **Modo de desarrollador**.
4. Tocá **Cargar descomprimida** y elegí la carpeta `TransWord`.
5. Recargá las pestañas que tenías abiertas. Para tenerla a mano, fijala desde el ícono del rompecabezas.

> Instalada así no se actualiza sola. Para pasar a una versión nueva, reemplazá la carpeta y tocá ↻ en la tarjeta de TransWord.

### Firefox / LibreWolf

Firefox solo instala de forma permanente extensiones firmadas por Mozilla. Mientras TransWord no esté en la tienda de Firefox:

- **Para probarla** (se borra al cerrar el navegador): descargá **[transword-firefox.xpi](https://github.com/naelserin1/transword/releases/latest/download/transword-firefox.xpi)**, abrí `about:debugging#/runtime/this-firefox` → **Cargar complemento temporal…** y elegí el archivo.
- **Fija en LibreWolf o Firefox Developer/Nightly:** en `about:config` poné `xpinstall.signatures.required` en `false` y después instalá el `.xpi` desde `about:addons` → engranaje → **Instalar complemento desde archivo…**. Firefox común no permite este cambio.

### Desde el código

```bash
git clone https://github.com/naelserin1/transword.git
```

Cargá la carpeta clonada con **Cargar descomprimida** (Chrome) o el `manifest.json` desde `about:debugging` (Firefox).

## Cómo se usa

- **Doble clic** en una palabra, o arrastrá para seleccionar una frase (hasta 200 letras).
- El panel aparece en una esquina sin tapar el texto. `Esc`, la ✕ o un clic afuera lo cierra.
- Desde el ícono de la extensión: idiomas, posición del panel, modo minimalista, apagarla y ver tus últimas palabras.
- En campos de texto y formularios no hace nada, así no se mete con lo que escribís.

## Privacidad

TransWord no tiene servidores, cuentas, publicidad ni estadísticas.

- El texto que seleccionás y su oración van a **Google Translate** para traducirlos (o a **MyMemory** si Google no responde).
- Si es una sola palabra, también va a **Wiktionary** para saber si es un verbo conjugado.
- Los ajustes y las últimas palabras se guardan solo en tu navegador. Lo que buscás en ventanas privadas no queda en la lista.

No selecciones contraseñas ni datos privados con la extensión activada. Política completa: [naelserin1.github.io/transword/privacidad.html](https://naelserin1.github.io/transword/privacidad.html).

## Para desarrollar

| Archivo | Qué hace |
|---|---|
| `content.js` | Detecta la selección y su oración, y dibuja el panel (aislado con Shadow DOM). |
| `glossary.js` | Glosario de términos de hacking. Para sumar uno, agregá una línea. |
| `background.js` | Pide las traducciones (Google, con MyMemory de respaldo) y los tiempos verbales (Wiktionary). |
| `popup.html` · `popup.js` | Ajustes y últimas palabras. |
| `build.sh` | Arma los paquetes para Chrome y Firefox en `dist/`. |

Para sacar una versión: subí `version` en `manifest.json`, hacé commit y subí la etiqueta (`git tag v1.0.1 && git push --tags`). GitHub arma los paquetes y publica la release solo.

¿Falta un término en el glosario o algo traduce mal? Abrí un [issue](https://github.com/naelserin1/transword/issues) o mandá un pull request.

## Licencia

[MIT](LICENSE) · hecha por [@naelserin1](https://github.com/naelserin1)
