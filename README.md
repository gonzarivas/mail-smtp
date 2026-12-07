# Correo API — Panel SMTP, Buzones y Forwarding

API REST + panel de administración para enviar correos transaccionales, gestionar buzones reales y máscaras, leer bandejas por IMAP y configurar reenvío automático (**Forwarding**) con **Reverse Alias**. Compatible con **Coolify (`docker-mailserver`)**, **cPanel Mail (UAPI)** y cualquier **SMTP externo**.

---

## Características principales

- **Envío de correos por API (`POST /api/mail/send`)**: soporte de `to` (uno o varios), `cc`, `bcc`, `replyTo`, `from`/`fromName`, HTML/texto y **archivos adjuntos** (hasta 10 archivos / 15 MB en `base64`, Data URI o `utf8`, incluyendo `cid` inline).
- **Conexión SMTP Directa (sin usar la API)**: pestaña integrada en **Integración API** y en cada buzón de **cPanel Mail** con host, puertos (`465 SSL/TLS`, `587 STARTTLS`, `993 IMAP`) y código listo para copiar en `.env`, Node.js (Nodemailer), Laravel, Python, PHP (PHPMailer) y Outlook/Gmail.
- **Buzones reales + Lectura IMAP por API**: crea, cambia contraseña, elimina y **lee carpetas, bandeja y correos completos** de cualquier buzón real (`GET /api/mailboxes/:email/messages` y `/:uid`) usando las contraseñas cifradas en AES-256-GCM.
- **Forwarding con Reverse Alias en buzones reales**: activa o desactiva reenvío individual o masivo (`POST /api/mailboxes/forwarding/bulk`). Conserva copia en el buzón original, etiqueta el asunto (`[buzon@dominio]`) y al responder desde el correo destino la respuesta sale como el buzón original hacia el remitente original sin exponer el correo destino.
- **Correos enmascarados (aliases)**: creación individual con reenvío identificado, bandeja unificada y respuesta enmascarada (Reverse Alias).
- **Multi-dominio / Ambientes**: agrega, cambia y elimina dominios con generación automática de claves DKIM (en Coolify) o sincronización de dominios base/addon (en cPanel).
- **Subdominio exclusivo de API**: separa `https://tudominio.com` (panel web) de `https://api.tudominio.com` (solo responde `/api/*`).
- **API Keys recuperables con permisos (Scopes)**: claves cifradas en reposo (AES-256-GCM) con botones **Ver / Ocultar / Copiar / Revocar** y alcances **`Acceso completo` (`full`)** o **`Solo envío` (`send_only`)**.
- **Webhooks de correos entrantes (HMAC-SHA256)**: envía un `POST` instantáneo a tu backend cuando llega un correo (`alias.received`, `mailbox.forwarded`, `collector.received`), firmado en el header `X-Correo-Signature`.
- **Seguridad del panel**: protección anti fuerza bruta en `POST /api/auth/login` y cambio de correo/contraseña del administrador desde **Configuración**.
- **Backup y Migración portable (`.json`)**: exporta e importa buzones reales (con sus contraseñas y reglas de Forwarding/Reverse Alias) y máscaras para migrar entre servidores.

---

## Despliegue en Coolify

1. Sube el repositorio a GitHub.
2. En Coolify → **New Resource → Docker Compose** y selecciona `docker-compose.yml`.
3. Define las variables opcionales en **Environment Variables** (si usarás el servidor SMTP propio de Coolify):

```env
MAIL_DOMAIN=tudominio.com
MAIL_USER=noreply
MAIL_PASS=CambiaEstaClaveLarga123!

# Opcionales
FROM_LOCAL_PART=noreply
FROM_NAME=Correo API
# Zero-Touch (omite el wizard):
ADMIN_EMAIL=admin@tudominio.com
ADMIN_PASSWORD=UnaClaveSegura123!
```

4. Asigna tu dominio al servicio `api` (puerto interno `3000`). Si deseas separar el panel de la API, asigna ambos dominios al servicio `api` (puerto `3000`) y configúralos en el wizard o en **Configuración → URLs de acceso**.
5. Haz **Deploy** y completa el asistente (puedes elegir **Coolify SMTP propio**, **cPanel Mail con API Token** o **SMTP externo**).

> **Nota sobre puerto 25:** si usas el servidor SMTP propio (`docker-mailserver`), algunos VPS bloquean el puerto 25 por defecto; solicita su desbloqueo al proveedor si los envíos externos dan timeout.

---

## Referencia rápida de API

Todas las rutas aceptan `Authorization: Bearer sm_...` o `X-API-Key: sm_...`.

### 1. Envío de correos

- **`POST /api/mail/send`** — Envía correo con soporte de `cc`, `bcc` y `attachments`:

```json
{
  "from": "ventas@tudominio.com",
  "fromName": "Mi Empresa",
  "to": "cliente@ejemplo.com",
  "cc": ["copia@ejemplo.com"],
  "bcc": ["auditoria@ejemplo.com"],
  "subject": "Factura #1042 adjunta",
  "html": "<p>Adjuntamos tu comprobante.</p>",
  "text": "Adjuntamos tu comprobante.",
  "attachments": [
    {
      "filename": "factura.pdf",
      "content": "JVBERi0xLjQK...",
      "encoding": "base64",
      "contentType": "application/pdf"
    }
  ]
}
```

### 2. Buzones reales (creación, lectura IMAP y Forwarding)

| Método | Endpoint | Descripción |
| --- | --- | --- |
| `GET` | `/api/mailboxes` | Lista buzones reales, máscaras, dominios y estado IMAP |
| `POST` | `/api/mailboxes` | Crea un buzón real (`email`, `domain`, `password`, opcional `quota`, `useAsSmtp`, `forwardTo`, `tagSubject`, `reverseAlias`) |
| `PATCH` | `/api/mailboxes/:email/password` | Cambia la contraseña de un buzón real |
| `DELETE` | `/api/mailboxes/:email` | Elimina un buzón real |
| `GET` | `/api/mailboxes/:email/folders` | Lista carpetas IMAP (`INBOX`, `Sent`, `Junk`, etc.) |
| `GET` | `/api/mailboxes/:email/messages` | Lista correos recibidos en el buzón (`?folder=INBOX&limit=30&unseen=false`) |
| `GET` | `/api/mailboxes/:email/messages/:uid` | Abre un correo completo (`?folder=INBOX&markSeen=true&includeAttachments=false`) |
| `POST` | `/api/mailboxes/:email/messages/:uid/reply` | Responde un correo del buzón manteniendo `In-Reply-To` y `References` |
| `PATCH` | `/api/mailboxes/:email/forwarding` | Activa/edita/desactiva Forwarding + Reverse Alias en un buzón |
| `POST` | `/api/mailboxes/forwarding/bulk` | Activa o desactiva Forwarding en múltiples buzones a la vez |

> Si un buzón real ya existía antes en cPanel (su clave no está guardada en el panel), puedes pasar `X-Mailbox-Password: <clave>` al leer por IMAP, o cambiarle la clave una vez desde el panel para guardarla cifrada.

### 3. Máscaras (aliases) y Bandeja unificada

| Método | Endpoint | Descripción |
| --- | --- | --- |
| `POST` | `/api/mailboxes/aliases` | Crea una máscara individual (`email`, `domain`, `forwardTo`, `label`, `tagSubject`, `reverseAlias`) |
| `PATCH` | `/api/mailboxes/aliases/:email` | Pausa, activa o edita una máscara |
| `DELETE` | `/api/mailboxes/aliases/:email` | Elimina una máscara |
| `GET` | `/api/mailboxes/messages` | Lista correos de la bandeja unificada (`?alias=...&domain=...&limit=100`) |
| `GET` | `/api/mailboxes/messages/:id` | Abre un correo de la bandeja unificada |
| `POST` | `/api/mailboxes/messages/:id/reply` | Responde saliendo desde la máscara original |
| `POST` | `/api/mailboxes/sync` | Fuerza sincronización IMAP inmediata |
| `GET` | `/api/mailboxes/backup?includePasswords=true` | Exporta backup `.json` portable |
| `POST` | `/api/mailboxes/restore` | Restaura buzones y máscaras desde un backup `.json` |

---

## Desarrollo local

```bash
npm install
npm start
```

Panel: `http://localhost:3000`
