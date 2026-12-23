# iOS Desblock Web

Aplicación web **100% client-side** para auditoría técnica, validación Luhn y diagnóstico de dispositivos iOS. Funciona directamente en el navegador sin servidores externos ni bases de datos remotas: toda la persistencia se almacena localmente en el navegador del usuario (`localStorage`) y la criptografía utiliza **Web Crypto API** (`HMAC-SHA256` y `PBKDF2-SHA256`).

## Características principales

- **Activación por License Key + Usuario/Contraseña:** validación criptográfica `HMAC-SHA256` en tiempo real (`IOSD-<TIER>-<CODE8>-<SIG6>`) y contraseñas hasheadas con `PBKDF2-SHA256`.
- **Selector Dual (`Personal` / `Empresa`):**
  - **Modo Personal:** interfaz minimalista para inspección rápida equipo por equipo, Pegado Inteligente (*Smart-Paste*), medidor circular animado de viabilidad, exportación directa a PDF, historial compacto y personalización rápida de marca.
  - **Modo Empresa:** carga masiva Excel/CSV (`.xlsx` / `.csv`) con plantilla descargable y vista previa fila por fila, inventario con búsqueda y filtros, panel KPI ejecutivo, exportación masiva a Excel, certificados PDF y editor White-Label completo (Dark/Light, logo y color de acento).
- **Motor de diagnóstico calibrado:** normalización flexible de espacios para `EID`, `IMEI` e `IMEI 2` con verificación Luhn y caso calibrado de referencia (**iPhone 12 detectado — 93%**).
- **Privacidad total:** sin analíticas, sin tracking externo y con script automático de auditoría (`npm run audit:privacy`).

## Keys de demostración

Usá cualquiera de estas Keys válidas para activar una cuenta local al abrir la app:

- `IOSD-PRO-BF8FF26A-541E42`
- `IOSD-BIZ-CB8CD9A4-DDC419`
- `IOSD-ENT-42364550-BF388E`

Para emitir nuevas Keys desde la interfaz, presioná **`Ctrl + Shift + K`** (o tocá **"Admin Keys"** en la pantalla de acceso) e ingresá el PIN maestro de demostración configurado por el administrador.

## Desarrollo local

```bash
npm install
npm run dev
```

## Verificación

```bash
npm test
npm run audit:privacy
npm run build
```

## Publicación en GitHub Pages

El repositorio incluye el workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) configurado con rutas relativas (`base: './'` en `vite.config.js`).

1. Creá un repositorio nuevo en GitHub y subí la rama `main`.
2. En **Settings → Pages → Build and deployment**, seleccioná **Source: GitHub Actions**.
3. En cada `push` a `main`, GitHub Actions ejecutará `audit:privacy`, `test`, `build` y publicará automáticamente `dist/` en Pages.
