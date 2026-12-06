# ExporTrace — Frontend Web Client (React 19 + TypeScript 6 + Vite 8)

[![ExporTrace CI](https://github.com/luissamuelcontreraszaconeta/Integrador_II_Frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/luissamuelcontreraszaconeta/Integrador_II_Frontend/actions/workflows/ci.yml)

---

## 1. Descripción y Propósito de la Aplicación

El frontend de **ExporTrace** es una aplicación web empresarial tipo **SPA (*Single Page Application*)** construida con **React 19**, **TypeScript 6** y **Vite 8** que provee la interfaz operativa, ejecutiva y de gobierno para el sistema de trazabilidad hidrobiológica y certificación sanitaria de exportación.

Su propósito es ofrecer experiencias adaptadas por rol para:
- **Operaciones y Planta (`PRODUCCION`)**: Registro de lotes hidrobiológicos, carga de documentos PDF versionados (con hash SHA-256) y seguimiento del ciclo de vida del lote.
- **Calidad y Cadena de Frío (`QA`)**: Inspecciones y reinspecciones organolépticas (`QualityTrac`), carga de evidencias fotográficas verificables por SHA-256, monitoreo térmico de cámaras frigoríficas y resolución de incidentes de cadena de frío.
- **Logística y Comercio Exterior (`LOGISTICA`)**: Gestión de expedientes de certificación sanitaria ante **SANIPES** (`LogisTrac Comex`), programación de embarques, DUA, precintos y autorización de despacho internacional.
- **Supervisión Ejecutiva (`GERENCIA`)**: Tablero gerencial con KPIs consolidados, gráficas de rendimiento y consulta de auditoría.
- **Administración Empresarial (`ADMINISTRADOR`) y Gobierno Técnico (`SUPERADMIN`)**: Gestión de usuarios, matriz RBAC de 6 roles y 23 permisos (`65` asignaciones iniciales), políticas dinámicas de sesión, monitoreo y revocación de sesiones en vivo y bitácora inmutable de auditoría (`audit_logs`).
- **Centro de Soporte ITIL v4 Transversal (Todos los Roles)**: Reporte manual y contextual de incidencias (con cálculo automático de prioridad `P1`–`P4` y previsualización de SLA), gestión segura de borradores en `sessionStorage` y catálogo de 6 solicitudes de servicio (`SR-INF-01`..`04`, `SR-ACC-01`..`02`) sincronizadas con **Jira Service Management Cloud** a través del backend.
- **Verificación Pública QR (`/verificar/:token`)**: Portal público sin autenticación para validar la autenticidad y trazabilidad sanitaria de un lote escaneando su código QR.

---

## 2. Stack Tecnológico y Versiones Reales

Todas las versiones han sido verificadas directamente contra [`package.json`](./package.json) y [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

| Tecnología / Librería | Paquete npm | Versión Real | Propósito en el Frontend |
| :--- | :--- | :--- | :--- |
| **React & React DOM** | `react`, `react-dom` | `^19.2.8` | Renderizado declarativo de componentes, hooks y contextos (`AuthContext`, `LotContext`). |
| **TypeScript** | `typescript` | `~6.0.2` | Tipado estático estricto (`tsc -b`) para DTOs, contratos REST, roles, permisos e incidencias. |
| **Vite** | `vite`, `@vitejs/plugin-react` | `^8.2.2` / `^6.1.0` | Servidor de desarrollo HMR y empaquetador de producción optimizado (`dist/`). |
| **Tailwind CSS** | `tailwindcss`, `@tailwindcss/vite` | `^4.3.3` | Diseño visual corporativo responsive, temas oscuros/claros y estados semánticos. |
| **Lucide React** | `lucide-react` | `^1.38.0` | Iconografía vectorial para navegación, alertas, trazabilidad y mesa de ayuda. |
| **Recharts** | `recharts` | `^3.10.1` | Gráficos interactivos de perfiles térmicos de cadena de frío y métricas ejecutivas. |
| **QRCode React** | `qrcode.react` | `^4.2.0` | Generación vectorial (`QRCodeSVG`) de etiquetas QR de trazabilidad por lote. |
| **Oxlint** | `oxlint` | `^1.79.0` | Linter estático de alto rendimiento para TypeScript/React. |
| **Vitest & Testing Library** | `vitest`, `@testing-library/react`, `jsdom` | `^5.1.2` / `^16.3.3` / `^31.0.1` | Suite automatizada de `24` pruebas unitarias y de componentes (`npm run test`) para `BR-UAT-06`, precisión de pesos, recuperación `BR-UAT-07` y estados/reglas documentales (`OBS-RC3-01` / `OBS-RC3-02`). |
| **Node.js (CI)** | Runtime en GitHub Actions | `24` | Entorno de instalación reproducible (`npm ci`) y compilación en CI. |

---

## 3. Arquitectura y Comunicación con el Backend

El frontend se comunica exclusivamente con la **API REST del Backend Spring Boot** (`VITE_API_BASE_URL`). **Nunca** almacena ni utiliza credenciales de base de datos (MySQL / PostgreSQL / SQLite) ni API Tokens de Jira Service Management.

```mermaid
flowchart LR
    subgraph Browser["Navegador del Usuario (React 19 SPA)"]
        UI["Vistas por Rol & Modales\n(App.tsx / ReportIncidentModal)"]
        CTX["Contextos & Guardias\n(AuthContext / LotContext / roleGuard / SessionManager)"]
        API["Cliente HTTP Centralizado\n(apiClient.ts + auth.service.ts)"]
        STORE["Almacenamiento del Navegador\nlocalStorage (JWT, sesión, política)\nsessionStorage (borrador de incidencia 30m)"]
    end

    subgraph RenderBackend["ExporTrace Backend (Spring Boot 3.2.5)"]
        REST["REST API (/api/**)\nJwtAuthFilter & RBAC"]
    end

    subgraph ExternalServices["Servicios Conectados vía Backend"]
        MYSQL[("MySQL 8.0.46\nSmarterASP.NET")]
        R2[("Cloudflare R2 / S3\n(STORAGE_PROVIDER=s3)\nPDFs & Evidencias QA")]
        JIRA["Jira Service Management Cloud\n(Proyecto EXT)"]
    end

    UI --> CTX --> API
    API <--> STORE
    API -->|"HTTPS + Authorization: Bearer <JWT>\ncredentials: 'include' (Refresh Cookie)"| REST
    REST --> MYSQL
    REST --> R2
    REST --> JIRA
```

### Principios de Comunicación (`src/services/apiConfig.ts` y `src/services/apiClient.ts`)
- **Normalización de URL Base**: [`apiConfig.ts`](./src/services/apiConfig.ts) normaliza `VITE_API_BASE_URL` para que siempre termine en `/api` sin duplicar barras (`/`), y deriva `BACKEND_ROOT_URL` y `PUBLIC_APP_URL`.
- **Inyección Automática de JWT y Credenciales**: [`apiClient.ts`](./src/services/apiClient.ts) adjunta automáticamente `Authorization: Bearer <token>` y `credentials: 'include'`, detectando si el cuerpo es `FormData` (subida multipart de PDFs, evidencias QA o adjuntos de incidencias) o `application/json`.
- **Trazabilidad Técnica de Errores**: Cada error capturado por `apiClient.ts` construye un objeto tipado `ApiError` con `status`, `errorCode`, `technicalRequestId` (extraído de `X-Request-Id`, `X-Correlation-Id` o `correlationId` del backend), `fieldErrors` y `isNetworkError`.

---

## 4. Estructura de Directorios

```text
exportrace-ica-frontend/
├── .github/workflows/
│   └── ci.yml                                  # Pipeline GitHub Actions (Node 24, npm ci, tsc -b && vite build)
├── docs/                                       # Documentación funcional, RBAC, arquitectura de incidencias y matrices
├── public/                                     # Activos estáticos públicos
├── src/
│   ├── auth/
│   │   ├── auth.guard.ts                       # Verificación de sesión autenticada activa
│   │   ├── auth.service.ts                     # Login, refresh token con cola de suscriptores, keep-alive, logout y ruteo por rol
│   │   ├── auth.types.ts                       # Tipos UserRole, AuthUser, SessionPolicy, LoginResponse
│   │   └── role.guard.ts                       # Autorización de rutas y permisos granulares en cliente
│   ├── components/
│   │   ├── auth/
│   │   │   └── SessionManager.tsx              # Monitoreo de inactividad, preaviso de expiración y escucha de SESSION_REVOKED
│   │   ├── errors/
│   │   │   ├── ErrorBoundary.tsx               # Contención de errores React raíz y por módulo (BR-UAT-07)
│   │   │   └── GlobalErrorRecoveryView.tsx     # Pantalla de recuperación contextual, reintento, volver seguro y reporte ITIL/Jira
│   │   ├── layout/                             # AppLayout, Header, Sidebar (navegación filtrada por permisos), PageHeader
│   │   ├── lots/                               # LotTimeline, ColdChainGraph, TraceabilityQRCode, QRCodeModal, EditLotModal, CancelLotModal, QaEvidenceGallery
│   │   ├── notifications/                      # NotificationBell (contador en vivo y bandeja desplegable)
│   │   ├── support/
│   │   │   ├── IncidentErrorPanel.tsx          # Panel contextual de error operativo con acción directa de reporte ITIL
│   │   │   ├── IncidentPriorityBadge.tsx       # Badge visual para prioridades P1_CRITICAL..P4_LOW
│   │   │   ├── IncidentStatusBadge.tsx         # Badge de estados de incidencia y sincronización Jira
│   │   │   ├── ReportIncidentModal.tsx         # Modal guiado ITIL (manual y contextual), borrador aislado por usuario y previsualización SLA
│   │   │   └── SupportButton.tsx               # Botón flotante/acceso rápido al Centro de Soporte
│   │   └── ui/                                 # Button, Input, Modal, AlertCard, StatusBadge, StatsCard
│   ├── context/
│   │   ├── AuthContext.tsx                     # Estado reactivo del usuario autenticado, rol y permisos
│   │   └── LotContext.tsx                      # Estado y operaciones de lotes sincronizadas con el backend
│   ├── layouts/
│   │   └── SuperAdminLayout.tsx                # Layout dedicado de gobierno técnico para SUPERADMIN
│   ├── pages/
│   │   ├── Administration/                     # AdminDashboardPage, UserManagementPage, UserDetailPage, RoleManagementPage, ModuleManagementPage, AuditLogPage
│   │   ├── Dashboard/                          # DashboardPage adaptable por rol
│   │   ├── Login/                              # LoginPage (con banner informativo de expiración o revocación de sesión)
│   │   ├── Logistics/                          # LogisTracDashboardPage, CertificationTrackerPage, DispatchPage
│   │   ├── Lots/                               # LotsListPage, RegisterLotPage, LotDetailPage
│   │   ├── Management/                         # ManagementDashboardPage (KPIs ejecutivos)
│   │   ├── Notifications/                      # NotificationsPage
│   │   ├── Public/                             # PublicTraceabilityPage (/verificar/:token)
│   │   ├── Quality/                            # QualityDashboardPage, InspectionFormPage, ColdChainPage
│   │   ├── SuperAdmin/                         # Consola exclusiva SUPERADMIN (Dashboard, Users, Roles, Modules, Audit, Security, Settings)
│   │   ├── Support/                            # SupportCenterPage, ServiceCatalogPage, MyIncidentsPage, IncidentDetailPage, MyServiceRequestsPage, ServiceRequestDetailPage
│   │   └── Unauthorized/                       # UnauthorizedPage
│   ├── services/                               # apiConfig, apiClient, documentService, adminService, superAdminService, incidentService, serviceRequestService, notificationService
│   ├── types/                                  # Contratos TypeScript (incident.ts, serviceRequest.ts, lot.ts, admin.ts)
│   ├── utils/                                  # numericInput.ts (BR-UAT-06 y conversión exacta kg/TN), documentStatus.ts (OBS-RC3-01 y regla P0 OBS-RC3-02)
│   ├── App.tsx                                 # Enrutador SPA principal, protección RBAC y ErrorBoundary por módulo
│   └── main.tsx                                # Punto de entrada React 19 con ErrorBoundary raíz
├── tests/                                      # Suite Vitest (numericInput.test.ts, errorRecovery.test.tsx, documentStatus.test.ts — 24 tests)
├── .env.example                                # Plantilla de variables de entorno Vite sin secretos
├── package.json                                # Dependencias y scripts npm
├── render.yaml                                 # Especificación declarativa Render Static Site (rewrite /* -> /index.html)
├── tsconfig.json                               # Configuración TypeScript 6
└── vite.config.ts                              # Configuración Vite 8
```

---

## 5. Requisitos de Instalación

- **Node.js 20.19+ o 22+ / 24 LTS** (verificado en CI con **Node.js 24**).
- **npm 10+**.
- Instancia del **Backend de ExporTrace** en ejecución (`http://localhost:8080/api` en local o URL de Render).

---

## 6. Comandos de Instalación, Ejecución, Typecheck y Build

```bash
# 1. Instalar dependencias (desarrollo local)
npm install

# 2. Instalación limpia y reproducible (utilizada en GitHub Actions CI y Render)
npm ci

# 3. Iniciar servidor de desarrollo Vite con HMR en http://localhost:5173
npm run dev

# 4. Ejecutar verificación estricta de tipos TypeScript (tsc -b) y compilar bundle de producción en dist/
npm run build

# 5. Ejecutar linter estático (Oxlint)
npm run lint

# 6. Ejecutar suite de pruebas automatizadas (Vitest)
npm run test

# 7. Previsualizar localmente el bundle de producción compilado
npm run preview
```

---

## 7. Variables de Entorno Reales Utilizadas por Vite

Definidas en [`.env.example`](./.env.example) y consumidas exclusivamente en [`src/services/apiConfig.ts`](./src/services/apiConfig.ts):

| Variable | Valor Local por Defecto | Valor en Render (`exportrace-frontend`) | Propósito |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://localhost:8080/api` | `https://exportrace-backend.onrender.com/api` | URL base de la API REST del backend Spring Boot. |
| `VITE_PUBLIC_APP_URL` | `http://localhost:5173` | `https://exportrace-frontend.onrender.com` | Dominio público base codificado dentro de los códigos QR de trazabilidad (`/verificar/${qrToken}`). |
| `VITE_JIRA_PORTAL_URL` | `https://utp-team-f25gkbq9.atlassian.net/servicedesk/customer/portal/2` | `https://utp-team-f25gkbq9.atlassian.net/servicedesk/customer/portal/2` | Enlace público de contingencia al Portal de Soporte de Jira Service Management si el backend estuviera inaccesible. |

> **Regla de Seguridad**: Ninguna variable `VITE_*` contiene secretos, tokens ni credenciales. Toda comunicación autenticada con Jira Service Management o con MySQL ocurre exclusivamente en el servidor backend.

---

## 8. Módulos Funcionales y Navegación por Roles

Al autenticarse, `authService.getInitialRouteByRole(role)` redirige a cada perfil a su panel principal y [`Sidebar.tsx`](./src/components/layout/Sidebar.tsx) + [`role.guard.ts`](./src/auth/role.guard.ts) habilitan las vistas según el rol, sus permisos granulares (`permissions`) y excepciones de módulo:

| Rol Empresarial | Ruta Inicial post-Login | Módulos y Vistas Habilitadas en el Frontend |
| :--- | :--- | :--- |
| **`SUPERADMIN`** | `/superadmin` | Consola dedicada `SuperAdminLayout` (`/superadmin`, `/superadmin/users`, `/superadmin/roles`, `/superadmin/modules`, `/superadmin/audit`, `/superadmin/security`, `/superadmin/settings`) + acceso total a módulos operativos y Centro de Soporte (`/support/**`). |
| **`ADMINISTRADOR`** | `/dashboard/admin` | Panel Administrativo (`/admin`, `/dashboard/admin`), Gestión de Usuarios (`/admin/users`), Matriz de Roles (`/admin/roles` con sus 16 permisos asignados), Módulos (`/admin/modules`), Auditoría (`/admin/audit`), consulta transversal de Lotes/QA/Frío/Logística/Certificación/Despacho/Gerencia y Centro de Soporte (`/support/**`). |
| **`PRODUCCION`** | `/dashboard/operations` | Panel de Operaciones, Registro y edición de Lotes (`/lots`, `/lots/new`, `/lots/:id`), carga de documentos PDF del lote, consulta QA y Centro de Soporte (`/support/**`). |
| **`QA`** | `/dashboard/qa` | Panel `QualityTrac` (`/quality`, `/quality/inspect/:id`), carga y verificación SHA-256 de evidencias fotográficas, Monitoreo de Cadena de Frío (`/quality/coldchain`), consulta de Lotes/Certificación y Centro de Soporte (`/support/**`). |
| **`LOGISTICA`** | `/dashboard/logistics` | Panel `LogisTrac Comex` (`/logistics`), Certificación Sanitaria SANIPES (`/certification`), Autorización de Despacho (`/dispatch`), consulta de Lotes/Cadena de Frío y Centro de Soporte (`/support/**`). |
| **`GERENCIA`** | `/dashboard/management` | Dashboard Ejecutivo (`/management`, `/dashboard/management`), Auditoría (`/admin/audit`), consulta transversal de Lotes/QA/Frío/Logística/Certificación/Despacho y Centro de Soporte (`/support/**`). |
| **Público (Sin login)** | `/verificar/:token` | Portal Público de Verificación QR de Trazabilidad (`PublicTraceabilityPage`). |

---

## 9. Autenticación y Autorización

1. **Inicio de Sesión (`authService.login`)**: Envía credenciales a `POST /api/auth/login` con `credentials: 'include'`. Almacena el JWT (`exportrace_jwt_token`), el token de refresco (`exportrace_refresh_token`), el identificador de sesión (`exportrace_session_id`), la política dinámica del rol (`exportrace_session_policy`) y el perfil con sus permisos efectivos (`exportrace_auth_user`).
2. **Guardias de Ruta y Acción (`authGuard` y `roleGuard`)**:
   - Si el usuario no está autenticado e intenta acceder a una ruta protegida, se muestra `LoginPage` (o `SuperAdminLoginPage` para `/superadmin/**`), conservando la ruta profunda solicitada si tras iniciar sesión cuenta con permisos para ella.
   - En las vistas de administración (`UserManagementPage`, `UserDetailPage`, `RoleManagementPage`), los controles de interfaz respetan el alcance jerárquico (`BR-01`): `ADMINISTRADOR` no puede editar ni desactivar el rol `SUPERADMIN`, no puede marcar permisos fuera de su propio alcance de 16 permisos y no puede crear ni modificar cuentas `SUPERADMIN`.
3. **Gestor Activo de Sesión (`SessionManager.tsx`)**: Monitorea la actividad del usuario en el navegador, envía pulsos `POST /api/auth/keep-alive` cuando hay actividad real, muestra una alerta preventiva antes de que venza el `idleTimeoutMinutes` del rol y cierra la sesión automáticamente si se alcanza la inactividad máxima.

---

## 10. Manejo Diferenciado de `JWT_EXPIRED` y `SESSION_REVOKED` (`BR-01`)

El cliente HTTP ([`src/services/apiClient.ts`](./src/services/apiClient.ts)) y el servicio de autenticación ([`src/auth/auth.service.ts`](./src/auth/auth.service.ts)) diferencian estrictamente entre la expiración temporal del JWT y la revocación definitiva de una sesión:

```mermaid
sequenceDiagram
    participant UI as Componente React
    participant Client as apiClient.ts
    participant Auth as auth.service.ts
    participant API as Backend Spring Boot

    UI->>Client: apiRequest("/api/...")
    Client->>API: HTTP Request + Bearer <JWT>
    API-->>Client: HTTP 401 Unauthorized { errorCode, message }

    alt errorCode === "SESSION_REVOKED"
        Note over Client,Auth: Sesión revocada por cambio de permisos, rol, estado o logout administrativo
        Client->>Auth: handleSessionExpired("SESSION_REVOKED")
        Auth->>Auth: Limpia localStorage y NO invoca /api/auth/refresh
        Auth-->>UI: Evento "exportrace:session_expired" (code: SESSION_REVOKED)
        UI-->>UI: Redirección inmediata a Login con aviso de revocación
    else errorCode === "JWT_EXPIRED" (u otro 401 recuperable)
        Note over Client,Auth: Expiración temporal del access token con sesión activa
        Client->>Auth: refreshToken() -> POST /api/auth/refresh
        alt Refresh exitoso (200 OK)
            API-->>Auth: Nuevo JWT + Refresh Token
            Auth-->>Client: Nuevo JWT
            Client->>API: Reintenta petición original transparente
            API-->>UI: HTTP 200 OK
        else Refresh rechazado (401 SESSION_REVOKED / SESSION_EXPIRED)
            API-->>Auth: HTTP 401
            Auth->>Auth: handleSessionExpired(reason)
            UI-->>UI: Redirección a Login solicitando nueva autenticación
        end
    end
```

---

## 11. Reporte Manual y Contextual de Incidencias (`INC-BUG-01`)

El componente [`ReportIncidentModal.tsx`](./src/components/support/ReportIncidentModal.tsx) permite reportar incidencias desde cualquier vista del sistema en dos modalidades:

1. **Modo Manual**: Accesible desde el botón de soporte (`SupportButton.tsx`) en la barra superior/lateral o desde el Centro de Soporte (`/support`). El usuario selecciona la categoría, describe la incidencia, elige el nivel de **Impacto** (`HIGH`, `MEDIUM`, `LOW`), responde la pregunta guiada **`¿Puedes continuar con tu trabajo?`** (`NO_PUEDE_CONTINUAR`, `CONTINUA_PARCIALMENTE`, `PUEDE_CONTINUAR`), visualiza en tiempo real la prioridad ITIL calculada (`P1`–`P4`) junto con sus objetivos estimados de SLA (`15m/2h`, `30m/4h`, `2h/8h`, `4h/24h`), y opcionalmente adjunta un archivo de evidencia (`PNG`, `JPG`, `WEBP`, `PDF`, `TXT` o `LOG`, hasta `10 MB`) o asocia un lote.
2. **Modo Contextual (`isContextualMode`)**: Cuando ocurre un error operativo o bloqueo en una pantalla (por ejemplo, al intentar certificar o despachar un lote), la vista puede invocar el modal pasándole `contextualData` (`ContextualIncidentMetadata`), precargando automáticamente:
   - Ruta actual (`route`), módulo inferido (`module`), categoría sugerida, código de lote (`lotCode`), acción intentada (`actionAttempted`), código de estado HTTP (`httpStatus`), `errorCode` y `technicalRequestId`.
3. **Independencia de `LOTS_VIEW` (`INC-BUG-01`)**: El selector de lote relacionado es **opcional** y tolerante a permisos; los **6 roles** (`SUPERADMIN`, `ADMINISTRADOR`, `QA`, `PRODUCCION`, `LOGISTICA`, `GERENCIA`) pueden reportar incidencias manuales y contextuales sin bloqueos de carga ni errores `403`.

---

## 12. Gestión Segura de Borradores de Incidencias

Para evitar que el usuario pierda la información redactada si su token requiere renovación o si ocurre una interrupción temporal de red durante el envío:
- [`ReportIncidentModal.tsx`](./src/components/support/ReportIncidentModal.tsx) guarda automáticamente un borrador sanitizado (`SafeIncidentDraft`) en **`sessionStorage`** bajo la clave `exportrace_pending_incident_draft_v1`.
- **Seguridad del borrador**:
  - Solo almacena campos funcionales del formulario (`category`, `summary`, `description`, `additionalNotes`, `impact`, `workContinuity`, `relatedLotId`, `isContextualMode` y metadatos técnicos no sensibles). Jamás almacena tokens ni credenciales.
  - Expira automáticamente a los **30 minutos** (`30 * 60 * 1000 ms`).
  - Se elimina inmediatamente de `sessionStorage` (`clearSafeIncidentDraft()`) en cuanto la incidencia se registra con éxito o cuando el usuario descarta el borrador.

---

## 13. Solicitudes de Servicio e Integración con Jira mediante el Backend

En `/support/catalog` (`ServiceCatalogPage.tsx`), `/support/requests` (`MyServiceRequestsPage.tsx`) y `/support/requests/:id` (`ServiceRequestDetailPage.tsx`), los usuarios disponen del catálogo de **6 servicios ITIL**:
- **Solicitudes de Información**:
  - `SR-INF-01`: Consultar el seguimiento completo de un lote (`SLA: 4 horas hábiles`).
  - `SR-INF-02`: Consultar los documentos y el expediente de un lote (`SLA: 4 horas hábiles`).
  - `SR-INF-03`: Reportar problema en la información de un lote (`SLA: 4 horas hábiles para resultado inicial`, admite adjunto).
  - `SR-INF-04`: Solicitar corrección de información de un lote (`SLA: 1 día hábil desde aprobación`, requiere aprobación y admite adjunto).
- **Solicitudes de Acceso**:
  - `SR-ACC-01`: Solicitar la creación o activación de una cuenta (`SLA: 1 día hábil desde aprobación`, requiere aprobación y admite adjunto).
  - `SR-ACC-02`: Solicitar cambio o retiro de permisos de acceso (`SLA: 1 día hábil desde aprobación`, requiere aprobación y admite adjunto).
- **Sincronización con Jira a través del Backend**:
  - La vista de detalle muestra la clave del ticket en Jira (`EXT-*`), el estado de sincronización (`SYNCED`, `PENDING`, `FAILED`), el estado de aprobación y los **comentarios públicos** respondidos por los agentes desde Jira Service Management.
  - El usuario puede pulsar **"Actualizar desde Jira"** (`POST /api/service-requests/{id}/refresh-from-jira`) y los administradores pueden reintentar sincronizaciones pendientes (`POST /api/admin/service-requests/{id}/retry-sync`).

---

## 14. Manejo de Errores, Recuperación Contextual (`BR-UAT-07`) y Cierre UAT `v1.0.0-rc.3`

- **Pantalla de Recuperación Contextual ante Fallos (`ErrorBoundary` + `GlobalErrorRecoveryView`)**:
  - `ErrorBoundary` envuelve tanto la raíz de la aplicación (`main.tsx`) como cada módulo protegido (`App.tsx`), evitando pantallas en blanco ante errores inesperados de renderizado React.
  - `GlobalErrorRecoveryView` presenta un diagnóstico claro y sanitizado (sin exponer stack traces ni credenciales), incluye el `correlationId` / `technicalRequestId`, ofrece acciones de **Reintentar**, **Volver al módulo seguro** y **Reportar Incidencia ITIL** (abriendo `ReportIncidentModal` con contexto precargado y borrador aislado por usuario en `sessionStorage`), y habilita el acceso de contingencia al **Portal Público de Jira Service Management** (`VITE_JIRA_PORTAL_URL`) cuando el backend está inaccesible (`HTTP 502/503/504` o error de red).
  - `IncidentErrorPanel` integra la misma recuperación contextual dentro de formularios y operaciones de lotes, documentos, QA y soporte.
- **Ciclo de Vida de Lotes, Evidencias y Precisión Numérica (`BR-UAT-01` a `BR-UAT-06`)**:
  - Alta de lotes limpia (sin temperaturas ni documentos sintéticos), edición controlada con bloqueo optimista (`EditLotModal`) y anulación lógica auditada (`CancelLotModal`, bloqueada en UI y backend para lotes `REJECTED`, `IN_CERTIFICATION`, `CERTIFIED`, `READY_FOR_DISPATCH`, `DISPATCHED` y `CANCELLED` para todos los roles).
  - Carga y descarga binaria autenticada de PDFs (`documentService.uploadLotDocument` / `downloadLotDocument`), verificación real bajo demanda (`GET /api/documents/{id}/verify`) con diferenciación honesta de disponibilidad e integridad (`OBS-RC3-01`: *Disponibilidad no comprobada*, *Archivo disponible*, *Integridad verificada*, *Archivo no disponible*, *Integridad comprometida*, *Almacenamiento temporalmente no disponible*) y regularización mediante nueva versión sin borrado histórico.
  - Regla documental obligatoria P0 (`OBS-RC3-02`, Opción A) sincronizada con el backend en `ValidationChecklist` y `ExpedienteDigitalView`: exige versiones activas, disponibles e íntegras de ambos tipos obligatorios (`DECLARACION_JURADA` y `TICKET_PESAJE`).
  - Galería autenticada de evidencias QA (`QaEvidenceGallery`) con verificación criptográfica SHA-256.
  - Entrada numérica decimal segura (`src/utils/numericInput.ts`): permite borrar y escribir valores negativos/decimales sin insertar `"0"` automáticamente, y conserva precisión decimal en pesos (`28.5 TN`, `28.125 TN`, enteros y `KG`) sincronizada con `pesoNetoKg` canónico sin redondeos indebidos.
- **Centro de Notificaciones (`NotificationBell.tsx` y `NotificationsPage.tsx`)**: Consulta periódicamente `GET /api/notifications/unread-count` y `GET /api/notifications`, mostrando alertas operativas (cadena de frío, inspecciones QA, certificaciones SANIPES, cambios de estado de tickets) con marcado individual (`PATCH /api/notifications/{id}/read`) o masivo (`PATCH /api/notifications/read-all`).

---

## 15. Compilación y GitHub Actions CI

El workflow [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (**ExporTrace CI**) se ejecuta automáticamente en cada `push` y `pull_request` hacia `main`:
1. Configura **Node.js 24** en `ubuntu-latest` con caché de `npm`.
2. Ejecuta `npm ci` para instalar dependencias de forma determinística desde `package-lock.json`.
3. Ejecuta `npm run build` (`tsc -b && vite build`), verificando que existan **0 errores de tipos TypeScript** y generando el bundle estático de producción en `dist/`.

---

## 16. Despliegue en Render Static Site y Procedimiento de Rollback (`v1.0.0-rc.3`)

El repositorio incluye [`render.yaml`](./render.yaml) preconfigurado para desplegar en **Render Static Site** (`exportrace-frontend`) desde la rama `main`:

| Parámetro en Render | Valor Configurado |
| :--- | :--- |
| **Service Type** | `Static Site` |
| **Branch** | `main` |
| **Build Command** | `npm ci && npm run build` |
| **Publish Directory** | `dist` |
| **Rewrite Rule (SPA)** | `Source: /*` → `Destination: /index.html` (`Action: Rewrite 200`) |
| **Environment Variables** | `VITE_API_BASE_URL=https://exportrace-backend.onrender.com/api`<br>`VITE_PUBLIC_APP_URL=https://exportrace-frontend.onrender.com`<br>`VITE_JIRA_PORTAL_URL=https://utp-team-f25gkbq9.atlassian.net/servicedesk/customer/portal/2` |

### Secuencia de Despliegue y Rollback Seguro
1. **Orden de publicación**: Desplegar primero el backend `v1.0.0-rc.3` y verificar `GET /api/health` → `UP`; luego fusionar el frontend `v1.0.0-rc.3` hacia `main` y etiquetar `v1.0.0-rc.3`.
2. **Smoke check post-despliegue**: Verificar login, listado/detalle/edición de lote con decimales (`28.5 TN`), carga/descarga de PDF, galería de evidencias QA y pantalla de recuperación contextual.
3. **Rollback inmediato (< 3 min)**: Desde el panel de Render (`exportrace-frontend` → *Events*), ejecutar **Rollback to previous deploy** hacia el despliegue estable `v1.0.0-rc.2` (compatible hacia atrás con los contratos REST del backend).

---

## 17. Limitaciones Conocidas y Estado Real de `v1.0.0-rc.3`

| Actividad / Componente | Estado Real Actual | Detalle |
| :--- | :--- | :--- |
| **Despliegue base `v1.0.0-rc.2` en Render Static Site** | **EN OPERACIÓN (`PASS`)** | Conectado a `exportrace-backend` sobre MySQL 8.0.46 (SmarterASP.NET) y Jira Service Management Cloud. |
| **Cierre UAT `v1.0.0-rc.3` (`BR-UAT-01`..`07`, precisión de pesos, `REJECTED -> CANCELLED`, `OBS-RC3-01`, `OBS-RC3-02`)** | **COMPLETADO Y VERIFICADO EN RAMA LOCAL (`fix/uat-rc3-closure`)** | Suite Vitest (`24/24` aprobadas), `npm run build` (`tsc -b && vite build`) y `npm run lint` (`oxlint`) con `0` errores, y evidencias visuales UAT actualizadas. Listo para autorización de publicación `v1.0.0-rc.3`. |
| **Persistencia de binarios en la nube (Cloudflare R2)** | **VALIDADO EN LABORATORIO (`12/12 PASS`) / LISTO PARA PRODUCCIÓN (`exportrace-prod-files`)** | Integración real Cloudflare R2 validada (`R2-01`..`R2-12`). En despliegue productivo `v1.0.0-rc.3` se publicará junto con `STORAGE_PROVIDER=s3` sobre bucket dedicado `exportrace-prod-files` previa conservación de archivos históricos recuperables. |
| **Certificado TLS MySQL con SAN (`VERIFY_IDENTITY`)** | **PENDIENTE DEL PROVEEDOR (BACKEND)** | El backend opera sobre `TLSv1.3` con `sslMode=REQUIRED` como excepción temporal académica mientras SmarterASP.NET emite certificado con SAN. |

### Documentación Técnica Complementaria en [`docs/`](./docs/)
- [`docs/ADMIN_RBAC.md`](./docs/ADMIN_RBAC.md) y [`docs/RBAC_MATRIX.md`](./docs/RBAC_MATRIX.md): Especificación de roles, permisos y gobierno RBAC.
- [`docs/SUPERADMIN.md`](./docs/SUPERADMIN.md): Arquitectura de la consola de SuperAdministración y políticas dinámicas de sesión.
- [`docs/GESTION_INCIDENCIAS_ARQUITECTURA.md`](./docs/GESTION_INCIDENCIAS_ARQUITECTURA.md) y [`docs/JIRA_SERVICE_MANAGEMENT_SETUP.md`](./docs/JIRA_SERVICE_MANAGEMENT_SETUP.md): Integración ITIL v4 con Jira Service Management Cloud.
- [`docs/CI_GITHUB_ACTIONS.md`](./docs/CI_GITHUB_ACTIONS.md) y [`docs/DEPLOYMENT_STORAGE.md`](./docs/DEPLOYMENT_STORAGE.md): Integración continua y consideraciones de almacenamiento en despliegue cloud.
