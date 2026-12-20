# DeceptionNet: instalación y demostración local

El proyecto es un laboratorio académico. Las empresas A y B, sus agentes y sus señuelos son simulados. El panel y la API se publican únicamente en localhost. Los señuelos locales se ofrecen en la interfaz Host-Only `192.168.56.1` mediante un relé Windows; los señuelos remotos funcionan dentro de redes internas de Docker.

## Requisitos

Windows, Docker Desktop con Compose, Python 3 y Node.js. Para crear el certificado local se requiere `python -m pip install -r agentes/requirements-tools.txt`. Los paquetes del panel y la API se instalan durante la construcción de las imágenes. Los paquetes del panel y la API se instalan durante la construcción de las imágenes; el asistente de cuentas usa módulos nativos de Node.

## Puesta en marcha de un laboratorio nuevo

Trabajar desde la carpeta raíz. Estos pasos son para una instalación nueva: no reemplazar un `.env` existente ni borrar volúmenes de una instalación anterior.

1. Copiar `.env.example` a `.env` únicamente si no existe y establecer una contraseña local propia de PostgreSQL.
2. Iniciar la infraestructura y dejar que el analizador prepare las tablas iniciales:

   ```powershell
   docker compose up -d --build redis postgres analyzer
   ```

3. Preparar roles y migraciones en este orden. Los guiones guardan secretos en `.secrets`, fuera del control de versiones. Esperar a que PostgreSQL y el analizador estén activos antes de ejecutarlos:

   ```powershell
   python api/provisionar.py
   python api/provisionar_auth.py
   python api/provisionar_mtd.py
   python api/provisionar_controlador.py
   Get-Content migraciones/015_multicliente.sql -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
   python api/provisionar_rls.py
   Get-Content migraciones/017_agentes.sql -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
   python api/provisionar_remoto.py
   python api/provisionar_panel.py
   Get-Content migraciones/032_rol_administrador_unico.sql -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
   Get-ChildItem migraciones -File | Where-Object Name -Match '^02[3-9]_' | Sort-Object Name | ForEach-Object {
     Get-Content -LiteralPath $_.FullName -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
     if ($LASTEXITCODE -ne 0) { throw "Falló la migración $($_.Name)" }
   }
   python agentes/preparar_secretos.py
   ```

Para actualizar una instalación existente, aplica solo `029_trazabilidad_mtd.sql` con el comando de PostgreSQL del paso 3 y reconstruye `api` y `panel`. La vista de alerta muestra órdenes manuales del mismo agente en los cinco minutos siguientes, sin atribuir su causa a la alerta.

4. Iniciar la plataforma central y los dos despliegues independientes:

   ```powershell
   docker compose up -d --build
   docker compose -f agentes/empresa_a/compose.yaml up -d --build
   docker compose -f agentes/empresa_b/compose.yaml up -d --build
   ```

   Para el uso normal de la demostración desde Kali, en vez del primer comando ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\iniciar_laboratorio_kali.ps1`. Ese script inicia la plataforma y mantiene el relé activo en la misma ventana. El relé escucha solo en `192.168.56.1`; no publiques sus puertos en otras interfaces. Si el gateway de la red Docker `deceptionnet_laboratorio` cambia de `172.27.0.1`, actualiza `DOCKER_PROXY_IP` en `.env` para que Web y MariaDB solo confíen en el proxy correcto.

5. Abrir `http://127.0.0.1:8081`. Si se trata de una instalación nueva, abrir localmente `.secrets/bootstrap_token` y configurar la contraseña de `admin`. No compartir el código ni los archivos de `.secrets`.

El panel permite registrar organizaciones y sus credenciales desde **Empresas**, con la cuenta administradora del laboratorio. El alta crea el espacio aislado; conectar agentes y sensores sigue siendo una configuración del despliegue fuera del panel. Las cuentas temporales de A y B usadas por los guiones se desactivan al finalizar. Para exponer el proyecto usando los nuevos controles, consulta **GUIA_PRESENTACION_EXTERNA.md**.

## Comprobar los servicios y preparar la exposición

```powershell
docker compose ps
docker compose -f agentes/empresa_a/compose.yaml ps
docker compose -f agentes/empresa_b/compose.yaml ps
```

Para demostrar las conexiones y alertas de los tres señuelos desde ventanas separadas, sigue [GUIA_PRESENTACION_EXTERNA.md](GUIA_PRESENTACION_EXTERNA.md). Cada conexión o intento se inicia manualmente.

Para acceder de forma opcional a las empresas simuladas A y B con usuarios propios, inicia sus despliegues y ejecuta `pwsh -NoProfile -File .\api\crear_usuarios_demo.ps1`. El asistente solicita contraseñas diferentes sin mostrarlas y presenta los nombres de usuario. Para desactivarlos después, ejecuta `node api/usuarios_demo.mjs desactivar USUARIO_A USUARIO_B`, sustituyendo los nombres por los que recibiste.

## Límites técnicos

RLS protege las lecturas de los roles específicos; el proceso API tiene acceso a las credenciales de todos ellos y el propietario de las tablas puede eludir RLS. El ingreso de agentes aplica la identidad y el alcance de las órdenes en el servidor; no sustituye una revisión de seguridad integral. TLS usa un certificado autofirmado local y tokens estáticos de laboratorio. Las órdenes entregadas cuyo resultado no se conozca permanecen en estado entregado hasta recibir confirmación o revisión: no se presume que hayan fallado. El planificador periódico solo existe dentro del experimento. Cowrie no publica el puerto 2222 en el host; Kali accede por el gateway MTD en el puerto activo 2201–2203. El prototipo no está preparado para Internet ni para clientes reales.
