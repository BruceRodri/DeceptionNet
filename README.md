# DeceptionNet

DeceptionNet es un laboratorio académico para observar intentos de acceso contra señuelos SSH, web y MySQL. Una persona inicia las pruebas desde Kali Linux; el panel registra en vivo lo que recibió cada señuelo, las reglas que se activaron y las respuestas MTD.

El proyecto se ejecuta localmente con Docker Desktop. No está diseñado para proteger una red de producción ni para exponer sus servicios a Internet.

## Qué hace

- **SSH:** Cowrie ofrece una terminal falsa y registra conexiones, autenticaciones y comandos escritos. El MTD del laboratorio puede cambiar el puerto SSH de entrada entre `2201`, `2202` y `2203`.
- **Web:** un portal ficticio registra visitas e intentos de acceso. Las credenciales y los datos de demostración son inventados.
- **MySQL:** MariaDB expone una base de datos de proveedores con filas ficticias y acceso de solo lectura para la cuenta de demostración.
- **Panel:** muestra eventos, alertas y cambios de puerto. Las solicitudes se inician desde Kali u otra ventana; el panel las observa.
- **Empresas:** puedes registrar una empresa y conectar un agente. El agente instala un señuelo **web** y remite sus eventos solo a esa empresa. `LAB_LOCAL` es el laboratorio de los tres señuelos y no admite agentes empresariales.

## Cómo funciona

```text
Kali Linux → relé Host-Only → señuelo → colector → Redis → analizador → PostgreSQL
                                                               ↓
                                                   API y panel en vivo
```

El relé de Windows conserva la IP de Kali al pasar por Docker Desktop. Los colectores normalizan eventos, Redis los transporta y el analizador evalúa las reglas. PostgreSQL conserva eventos y alertas; el panel consulta la API y recibe cambios en vivo.

## Requisitos

- Windows con Docker Desktop y Docker Compose.
- Python 3 para la preparación inicial y el relé Host-Only.
- VirtualBox con Kali Linux en una red **Host-Only** `192.168.56.0/24` para la demostración desde otra máquina.
- Cliente `mariadb` o `mysql` en Kali para la prueba MySQL.

## Preparar una instalación nueva

Desde la raíz del repositorio, abre PowerShell. No reemplaces un `.env` existente ni borres volúmenes de una instalación que ya tenga datos.

1. Crea `.env` desde la plantilla y cambia la contraseña local de PostgreSQL:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

2. Instala las herramientas Python requeridas y levanta PostgreSQL, Redis y el analizador:

   ```powershell
   py -3 -m pip install -r agentes/requirements-tools.txt
   docker compose up -d --build redis postgres analyzer
   docker compose ps
   ```

   Espera hasta que PostgreSQL figure como `healthy`.

3. Ejecuta los preparadores de roles y las migraciones iniciales en este orden:

   ```powershell
   py -3 api/provisionar.py
   py -3 api/provisionar_auth.py
   py -3 api/provisionar_mtd.py
   py -3 api/provisionar_controlador.py
   Get-Content migraciones/015_multicliente.sql -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
   py -3 api/provisionar_rls.py
   Get-Content migraciones/017_agentes.sql -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
   py -3 api/provisionar_remoto.py
   py -3 api/provisionar_panel.py
   Get-ChildItem migraciones -File | Where-Object Name -Match '^(02[3-9]|03[0-8])_' | Sort-Object Name | ForEach-Object {
     Get-Content -LiteralPath $_.FullName -Raw | docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
     if ($LASTEXITCODE -ne 0) { throw "Falló la migración $($_.Name)" }
   }
   py -3 agentes/preparar_secretos.py
   ```

   Los secretos locales se guardan en `.secrets/`, que Git ignora.

## Iniciar y abrir el panel

1. Configura el adaptador Host-Only de Kali en `192.168.56.0/24`; confirma que Windows tenga `192.168.56.1` en ese adaptador.
2. En PowerShell, desde la raíz del proyecto, inicia la plataforma y el relé:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\iniciar_laboratorio_kali.ps1
   ```

   Deja esa ventana abierta mientras haces la demostración. Si el script indica que falta `192.168.56.1`, corrige primero la red Host-Only de VirtualBox.

3. En Windows abre [http://127.0.0.1:8081](http://127.0.0.1:8081). En una instalación nueva, configura la contraseña de `admin` con el código local de `.secrets/bootstrap_token`. No compartas ese archivo.

## Probar desde Kali

En otra ventana de Kali, comprueba la red y detecta cuál puerto SSH está activo:

```bash
ip -brief address
nmap -sV -p 2201-2203,8088,3307 192.168.56.1
```

La IP de Kali debe estar en `192.168.56.0/24`. Mantén **Monitoreo en vivo** abierto en el panel para observar cada prueba.

### SSH

Usa el puerto que Nmap identificó como SSH abierto y credenciales ficticias:

```bash
ssh -p 2201 usuario_demo@192.168.56.1
```

Dentro de la terminal falsa escribe `pwd`, `whoami`, `ls -la` y `exit`. Cambia `2201` por el puerto activo. Cowrie registra los comandos ingresados; no ejecuta esos comandos en Windows.

### Web

El portal también se puede abrir en el navegador de Kali: `http://192.168.56.1:8088`. Para registrar tres intentos fallidos reales contra el formulario:

```bash
for i in 1 2 3; do
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' \
    --data-urlencode 'username=intruso' \
    --data-urlencode 'password=prueba-falsa' \
    http://192.168.56.1:8088/login
done
```

El panel debe mostrar los eventos web y, si el umbral configurado es tres dentro de 300 segundos, una alerta.

### MySQL

Desde Kali conecta al servicio MariaDB ficticio:

```bash
mariadb -h 192.168.56.1 -P 3307 -u consultor_demo -p proveedor_demo
```

Cuando solicite contraseña, escribe `DeceptionNet-Lab-Only-2026!`. Después consulta las tablas:

```sql
SHOW TABLES;
SELECT id, empresa, estado FROM proveedores ORDER BY id;
exit
```

La base tiene datos inventados y el usuario de demostración solo puede leer.

## Registrar una empresa y su agente

1. Entra como administrador del laboratorio, abre **Empresas y agentes** y pulsa **Registrar empresa**. Escribe el nombre de la empresa y elige el nombre de su primer agente. Se crean juntos la empresa y su primer agente; ninguno de los dos necesita que el administrador ya tenga cuenta.
2. Guarda en privado el código de activación de un solo uso (vence en 24 horas). En la pantalla de inicio de sesión, el responsable elige **Activar cuenta de empresa** y crea su usuario y contraseña. Si se pierde el código, el administrador del laboratorio puede generar otro mientras la cuenta esté pendiente. Para entrar, escribe tu usuario y contraseña en el mismo inicio de sesión. El nombre de usuario es único en DeceptionNet, sin importar la empresa ni las mayúsculas y minúsculas. El administrador de empresa puede editar **Mi perfil** y consultar sus agentes; solo el laboratorio puede instalar, retirar o administrar credenciales.
3. Sigue el asistente de instalación: descarga el archivo y copia la credencial con su botón; abre PowerShell desde Inicio y ejecuta el comando que te muestra el panel. Pega la credencial solo cuando el instalador la pida. El asistente comprueba si el agente ya está operativo. Puedes reabrirlo desde **Gestionar agentes**.
4. **Eliminar agente** lo quita del inventario activo y revoca sus credenciales. Los eventos y alertas ya recibidos no se borran. No detiene ni desinstala los contenedores del agente en la PC.
5. El instalador elige dos puertos consecutivos disponibles desde 8090. Si detienes un agente con `docker compose stop` en su carpeta, otra instalación puede reutilizar esa pareja. Una reinstalación conserva los puertos de ese mismo agente si sigue en ejecución.
6. **Desactivar empresa**, desde su tarjeta en el laboratorio, corta sus sesiones, códigos pendientes y credenciales de agentes. Conserva el historial. Las empresas desactivadas no salen en el mapa. Para volver a habilitar una, abre **Empresas desactivadas → Reactivar empresa**. No se restauran sesiones ni credenciales antiguas de agentes. El administrador que ya tenía cuenta puede entrar de nuevo con su contraseña; una cuenta pendiente requiere un código nuevo. Para liberar los puertos debes detener sus contenedores en la PC.

Para actualizar una instalación existente, aplica únicamente las migraciones nuevas pendientes en orden y reconstruye la API y el panel. No recrees los volúmenes de datos.

El agente empresarial disponible instala un señuelo **HTTP**; no reemplaza los señuelos SSH ni MySQL del laboratorio. Para instalarlo, ejecutar el instalador y cambiar manualmente el puerto web, sigue la guía opcional en [`docs/GUIA_PRESENTACION_EXTERNA.md`](docs/GUIA_PRESENTACION_EXTERNA.md).

## Qué debes observar

- En **Monitoreo en vivo**: sensor, IP de origen, hora, evento y alerta.
- En una sesión SSH: comandos que enviaste al señuelo.
- En **Defensa MTD**: puerto SSH anterior y nuevo después de una rotación aplicada.
- Para empresas: eventos visibles solo al iniciar sesión en la empresa correspondiente.

## Detener el laboratorio

Pulsa `Ctrl+C` en la ventana del relé. Para detener también los contenedores, desde la raíz del proyecto ejecuta:

```powershell
docker compose stop
```

No uses `docker compose down -v` si quieres conservar los datos del laboratorio.

## Documentación adicional

El README contiene el recorrido esencial. Los detalles opcionales de Kali, arquitectura y presentación están en [`docs/`](docs/):

- [`GUIA_KALI.md`](docs/GUIA_KALI.md): comandos completos, MTD y resolución de problemas.
- [`GUIA_PRESENTACION_EXTERNA.md`](docs/GUIA_PRESENTACION_EXTERNA.md): recorrido de exposición y demostración de empresas.
- [`ARQUITECTURA.md`](docs/ARQUITECTURA.md): componentes, redes y flujo técnico.
- [`Guia_DeceptionNet_Demostracion.pdf`](docs/Guia_DeceptionNet_Demostracion.pdf): guía descargable para la presentación.

## Seguridad y alcance

Ejecuta estas pruebas solo en el laboratorio local. Mantén Kali en la red Host-Only y no uses credenciales personales. No subas `.env`, `.secrets/`, contraseñas ni credenciales de agentes al repositorio. Los honeypots, empresas y registros del proyecto son un laboratorio académico; no son sistemas de producción.

### Alertas de cada empresa

Desde la cuenta de empresa, abre **Reglas de alerta** y elige el número de solicitudes y el tiempo para su señuelo web. Se cuenta por señuelo y origen. El valor predeterminado es 10 solicitudes en 300 segundos, salvo configuración del entorno. La empresa no tiene acceso a Empresas ni a los controles de Defensa MTD. Los eventos siguen visibles en Actividad en vivo.
