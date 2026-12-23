# iOS Desblock Web

Aplicación web **100% client-side** para auditoría técnica, validación Luhn y diagnóstico de dispositivos iOS con diseño estilo Apple, animaciones 3D y privacidad total.

## Características principales

- **Pantalla de actualización 3D (`VERSIÓN ANTIGUA`):** aviso inicial bloqueante con botón **`OK`**, barra de carga de **30 segundos** y actualización automática de tarifas (`$36.000 → $41.000`, `$165.000 → $170.000`, `$700.000 → $705.000`).
- **Planes & Activación por License Key (`1 Key = 1 análisis`):** validación criptográfica `HMAC-SHA256` en Web Crypto API (`IOSD-<TIER>-<CODE8>-<SIG6>`) y contraseñas hasheadas con `PBKDF2-SHA256`. Cada Key permite analizar **1 solo dispositivo**.
- **Privacidad de datos en pantalla:** todos los campos de identificadores (`SN`, `iOS`, `MEID`, `EID`, `IMEI`, `IMEI 2`) y el historial permanecen enmascarados (`****`) por defecto con botón **Mostrar/Ocultar Datos**.
- **Diagnóstico calibrado:** valida estrictamente los datos exactos del equipo de referencia, muestra **`iPhone 13 detectado`**, medidor rojo **`40%`**, explicación de herramientas gratuitas y **cartel rojo 3D** cerrable (`NO RECOMENDABLE`).
- **Selector Dual (`Personal` / `Empresa`):** flujo rápido individual + suite B2B con Excel/CSV (`.xlsx` / `.csv`), KPIs, PDF descargable (`jsPDF`) y editor White-Label.
- **Privacidad del repositorio:** cero tracking, cero analíticas externas y script automático `npm run audit:privacy`.

## Keys de demostración

- `IOSD-PRO-BF8FF26A-541E42`
- `IOSD-BIZ-CB8CD9A4-DDC419`
- `IOSD-ENT-42364550-BF388E`

Para emitir nuevas Keys desde la web: **`Ctrl + Shift + K`** (o botón `"Admin Keys"`).

## Desarrollo y verificación

```bash
npm install
npm run dev
npm test
npm run audit:privacy
npm run build
```

## Publicación en GitHub Pages

El repositorio incluye [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) con rutas relativas (`base: './'` en `vite.config.js`). Subí la rama `main` a un repositorio público de GitHub y seleccioná **Settings → Pages → Source: GitHub Actions**.
