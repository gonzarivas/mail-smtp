# Dispatch — SMTP Mail API

API + panel de administración para enviar correos transaccionales. Diseñado para **Coolify** con configuración prácticamente automática: el `docker-compose.yml` levanta la API y un servidor SMTP interno (`docker-mailserver`) en la misma red Docker.

## Qué se configura automáticamente en Coolify

- **Red interna SMTP (`mail:587`)**: la API habla con el contenedor `mail` sin usar la IP pública y acepta el certificado TLS interno automáticamente.
- **Creación y sincronización del buzón**: `mail-init` crea `${MAIL_USER}@${MAIL_DOMAIN}` y sincroniza su contraseña `MAIL_PASS` de forma idempotente en cada despliegue.
- **Extracción automática de clave DKIM**: `mail-init` genera las claves OpenDKIM y la API lee el registro TXT público desde el volumen compartido `mail-config` (solo lectura) para mostrarlo listo para copiar con 1 clic.
- **Detección automática de IP pública y `PUBLIC_URL`**: detecta la IP del VPS para el registro `A` y toma la URL pública de Coolify (`PUBLIC_URL` / `SERVICE_URL_API` / `SERVICE_FQDN_API`).
- **`JWT_SECRET` automático**: si no lo defines, se genera y persiste automáticamente en `/app/data/app.json`.
- **Activación rápida en 1 clic (o Zero-Touch)**:
  - **Modo Express (1 clic)**: al abrir el panel, Dispatch verifica automáticamente `mail:587`, la clave DKIM y la IP del VPS; solo ingresas tu correo/contraseña de administrador y activas.
  - **Modo Zero-Touch**: si además defines `ADMIN_EMAIL` y `ADMIN_PASSWORD` en Coolify, se autoconfigura al arrancar e imprime la API Key inicial en los logs del contenedor `api`.

## Variables mínimas en Coolify

En **New Resource → Docker Compose**, solo necesitas definir **3 variables**:

```env
MAIL_DOMAIN=tudominio.com
MAIL_USER=noreply
MAIL_PASS=CambiaEstaClaveLarga123!
```

### Variables opcionales

```env
# Identidad visible del remitente
FROM_LOCAL_PART=noreply
FROM_NAME=Dispatch

# Zero-Touch: si las defines, no necesitas abrir el wizard
ADMIN_EMAIL=admin@tudominio.com
ADMIN_PASSWORD=UnaClaveSegura123!
```

## Despliegue en Coolify

1. Sube el repositorio a GitHub.
2. En Coolify → **New Resource → Docker Compose** y selecciona `docker-compose.yml`.
3. Define `MAIL_DOMAIN`, `MAIL_USER` y `MAIL_PASS` en **Environment Variables**.
4. Asigna tu dominio al servicio `api` (puerto interno `3000`).
5. Haz **Deploy** y abre tu dominio:
   - El asistente muestra el estado en vivo de SMTP, DKIM e IP pública y te permite activar todo en **1 paso**.
   - Al terminar, copia tu **API Key** y los **registros DNS** (`A`, `SPF`, `DKIM`, `DMARC`) con un clic en tu proveedor DNS.

> **Nota sobre puerto 25:** algunos proveedores VPS bloquean el puerto 25 por defecto. Si los envíos hacia servidores externos fallan por timeout, solicita el desbloqueo del puerto 25 a tu proveedor.

## API de envío

```http
POST /api/mail/send
Content-Type: application/json
Authorization: Bearer sm_...
# (también acepta X-API-Key: sm_...)
```

```json
{
  "to": "destino@ejemplo.com",
  "subject": "Hola",
  "html": "<p>Mensaje</p>",
  "text": "Mensaje"
}
```

## Desarrollo local

```bash
npm install
npm start
```

Panel: `http://localhost:3000`
