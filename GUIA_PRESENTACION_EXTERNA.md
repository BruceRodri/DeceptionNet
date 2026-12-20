# Guía completa para probar DeceptionNet

Esta guía muestra cómo generar interacciones reales desde Kali Linux y ver en el panel los eventos, las alertas y la respuesta MTD. PowerShell se usa en Windows para iniciar o revisar Docker; Kali es el equipo atacante de las pruebas SSH, Web y MySQL.

## Qué hace el proyecto

DeceptionNet es un laboratorio académico de ciberseguridad defensiva. Ejecuta servicios señuelo (honeypots), registra interacciones manuales, aplica reglas para convertir ciertos eventos en alertas y presenta el recorrido en un panel. Su propósito es que puedas demostrar cómo se observa y responde a una actividad sospechosa en un entorno controlado.

En el laboratorio local hay tres señuelos: SSH con Cowrie, un portal de proveedores ficticio y MariaDB aislado con tablas y registros inventados. Para atacar desde Kali Linux, usa los pasos de [GUIA_KALI.md](GUIA_KALI.md). Al crear una empresa en el panel, se provisiona su cuenta y espacio separado. Al registrar e instalar su agente, se añade un señuelo HTTP de esa empresa y un canal para llevar sus eventos al servidor central.

## Cómo funciona

```text
Prueba real desde Kali o navegador
                 ↓
       Señuelo local o de empresa
                 ↓
 Colector del laboratorio o agente de empresa
                 ↓
 Analizador aplica reglas y registra la alerta
                 ↓
 PostgreSQL guarda eventos y alertas
                 ↓
 Panel muestra actividad, alerta e historial MTD
```

Un **evento** describe una interacción observada. Una **regla** evalúa su tipo, origen, cantidad y ventana de tiempo. Una **alerta** se guarda cuando la regla alcanza su umbral; la deduplicación evita repetir la misma alerta para el origen durante su ventana. El panel actualiza la actividad y conserva el detalle en el historial aunque se cierre el aviso visual. MTD significa *Moving Target Defense*: cambia el puerto por el que se ofrece un señuelo.

En empresas, el agente mantiene una cola local y reenvía eventos al servidor central. El panel filtra los datos por empresa. El MTD web de empresa es una acción manual entre dos puertos. El MTD automático disponible en este prototipo corresponde al gateway SSH del laboratorio.

## Recorrido recomendado

1. Inicia Docker Desktop y los servicios centrales. Entra al panel de administrador.
2. Presenta el flujo y ajusta los umbrales del laboratorio si quieres que la alerta se active tras menos intentos.
3. Desde Kali, inicia una sesión SSH y escribe comandos; abre el portal ficticio y accede a la base MariaDB con sus datos de laboratorio. Observa cada paso en el panel.
4. Enseña una rotación MTD del gateway SSH y verifica el resultado en los puertos.
5. En **Empresas**, registra una cuenta nueva y su agente. Descarga y ejecuta el instalador con la credencial de agente.
6. Inicia sesión con la cuenta de esa empresa, envía solicitudes HTTP al puerto activo desde otra ventana y observa su actividad y alerta.
7. Solicita el MTD manual de esa empresa, prueba el puerto anterior y el nuevo, y explica los límites actuales.

## Qué permite esta versión

| Área | Disponible ahora | Límite que conviene explicar |
| --- | --- | --- |
| Laboratorio | Señuelos SSH, Web y MySQL; umbrales editables y alertas | Las pruebas se hacen contra servicios locales del laboratorio |
| MTD del laboratorio | Rotación automática o manual del gateway SSH | Cowrie no publica el puerto 2222 en el host; Kali entra por el puerto activo 2201–2203 |
| Empresas | Crear empresas y usuarios; registrar agentes e instalar señuelos HTTP | El instalador de esta guía es para el mismo equipo y Docker Desktop local |
| MTD de empresa | Solicitar manualmente el cambio entre dos puertos web | No rota automáticamente por una alerta |
| Separación | Eventos y órdenes se asocian a cada empresa y agente | No es un servicio listo para desplegar en Internet ni en clientes reales |
| Sensores de empresa | HTTP del agente | Los adaptadores remotos SSH y MySQL son trabajo futuro |

La secuencia detallada de comandos empieza en la sección **Antes de comenzar**. Si ya tienes los contenedores en ejecución, puedes abrir directamente el panel y continuar en la sección 2 para el laboratorio o la sección 7 para una empresa.

Versión: fase 6 de agentes por empresa, 14 de noviembre de 2026. Usa tu instalación actual y tus cuentas existentes; no necesitas borrar datos para comenzar.

## Antes de comenzar

- **Laboratorio local:** cuenta admin del laboratorio, tres señuelos (SSH, Web y MySQL). Secciones 1 a 6.
- **Empresa creada por ti:** cuenta propia, agente instalado manualmente y un señuelo HTTP independiente. Secciones 7 y 8.
- **Comprobar aislamiento y continuidad:** sección 9. Apagar, reanudar y resolver errores: sección 10.
- **Panel:** http://127.0.0.1:8081. **Web del laboratorio:** http://127.0.0.1:8088. Son páginas distintas: el panel observa y el señuelo recibe las pruebas.
- **Evento:** una interacción registrada, como una conexión o un intento de acceso. **Alerta:** el detector encontró la cantidad de eventos que exige una regla. **Agente:** programa que transporta los registros del señuelo de una empresa al servidor central. **MTD:** cambia el punto de entrada disponible del señuelo.

Necesitas Docker Desktop en Windows y una VM Kali Linux con cliente SSH y MariaDB, conectada a la red Host-Only. El navegador de Kali sirve para el portal web. Cada interacción que envíes desde Kali llegará a un servicio señuelo y aparecerá en el panel; el panel no genera ataques.

## 1. Preparar las ventanas

1. Inicia Docker Desktop y espera a que esté listo.
2. En Windows abre PowerShell y ejecuta:

   ```powershell
   $proyecto = Join-Path $env:USERPROFILE 'Desktop\BRUCE 7MO SEMESTRE'
   $proyecto = Join-Path $proyecto 'APLICACIONES DISTRIBUIDAS\PARCIAL 2\DeceptionNet_Dia1'
   Set-Location -LiteralPath $proyecto
   powershell -NoProfile -ExecutionPolicy Bypass -File .\iniciar_laboratorio_kali.ps1
   ```
   El script inicia Docker y deja el relé activo en esa misma ventana. Mantenla abierta durante las pruebas desde Kali; al terminar, `Ctrl+C` detiene el relé y deja los contenedores encendidos.

3. Comprueba que `cowrie`, `canary-web`, `canary-bd`, sus colectores, `analyzer`, `gateway`, `controlador`, `api` y `panel` estén en ejecución. `postgres` y `redis` deben indicar `healthy`.
4. Abre [el panel](http://127.0.0.1:8081), entra con tu usuario **admin** y tu contraseña habitual, y selecciona **Monitoreo en vivo**.
5. Coloca el panel en una mitad de la pantalla y Kali en la otra. En Windows puedes usar la tecla de Windows junto con las flechas izquierda y derecha.
6. En **Del primer contacto a la respuesta**, sigue las etapas de origen, señuelo, análisis, alerta y respuesta. El selector permite volver a una alerta reciente; sus botones muestran el evento, la alerta y el historial MTD asociados.
7. En el panel observa las tres tarjetas: muestran el último evento y la última alerta **históricos**. Anota la hora o el número de la última alerta antes de comenzar. El aviso **Alerta nueva · En vivo** aparecerá cuando llegue una alerta nueva mientras el panel está conectado.

Las sesiones del panel duran diez minutos. Si caduca, vuelve a iniciar sesión. La etiqueta **En vivo** indica que el canal y las consultas están disponibles; ante una interrupción el panel puede consultar periódicamente y muestra su estado.

### Configurar cuándo se generan las alertas

En **Monitoreo en vivo → Configurar alertas**, el administrador del laboratorio puede definir, para SSH, Web y MySQL, la cantidad mínima y la ventana en segundos. Por ejemplo, establece Web y MySQL en **3 intentos en 300 segundos**, pulsa **Guardar reglas** y realiza cada intento manualmente. El contador agrupa por señuelo y origen: los eventos que ya estén dentro de la ventana pueden contar. La configuración guardada se aplica a los próximos eventos sin reiniciar el sistema. Tras una alerta, la misma regla y origen no producen otra alerta durante esa ventana; los eventos se siguen registrando. Para empezar la demostración desde cero, espera a que pasen la ventana configurada y la deduplicación de la alerta anterior. Los usuarios analistas pueden consultar las reglas, pero no modificarlas.

## 2. SSH: entrar al señuelo desde Kali

La prueba real se hace desde la VM Kali contra el gateway MTD del host. Abre [GUIA_KALI.md](GUIA_KALI.md) y ejecuta el comando SSH con el puerto que `nmap` identifique como SSH activo. El puerto directo 2222 no está publicado en el host.

Dentro de la sesión ficticia Cowrie escribe comandos como `whoami`, `pwd`, `ls -la` y `exit`. En **Monitoreo en vivo**, la tarjeta **Sesión SSH desde Kali** muestra conexión, autenticación, alerta y comandos escritos en orden. Al aceptar la conexión al shell falso se registra **Acceso aceptado al señuelo SSH**; la política adaptativa puede cambiar el puerto de entrada. Cowrie ofrece una shell falsa: los comandos quedan registrados como actividad del cliente y no se ejecutan en Windows. El relé Host-Only entrega al gateway la IP observada en Kali y la interfaz la muestra como origen.

La regla de conexiones SSH usa el umbral y la ventana que aparecen en **Configurar alertas**. Después de una alerta, espera la ventana de deduplicación antes de repetirla desde el mismo origen.

## 3. Web: portal ficticio desde Kali

Desde Kali abre `http://192.168.56.1:8088`, visita el portal y envía intentos con datos inventados. La página registra usuario y resultado; no conserva la contraseña. Para que la alerta por fallos sea reproducible, establece **Web = 3 intentos en 300 segundos** en **Monitoreo en vivo → Configurar alertas** y ejecuta en la terminal de Kali:

```bash
for i in 1 2 3; do
  printf 'Intento %s: ' "$i"
  curl -sS -o /dev/null -w 'HTTP %{http_code}\n' \
    --data-urlencode 'username=intruso' \
    --data-urlencode 'password=prueba-falsa' \
    http://192.168.56.1:8088/login
done
```

Kali debe mostrar tres respuestas `HTTP 401`. En el panel filtra **Web** y revisa los tres eventos `opencanary.http.3001`, su IP de origen y la alerta **intento_acceso_web_local**. Para mostrar la entrada al portal señuelo, usa `proveedor_demo` / `Acceso-Lab-2026!`: verás el panel ficticio de proveedores y una alerta inmediata **Credencial señuelo utilizada**.

En **Monitoreo en vivo**, elige la alerta reciente para fijar su origen, el evento que la disparó y la respuesta. La alerta de credencial aceptada es distinta del contador de intentos fallidos que se configura en **Configurar alertas**.

## 4. MySQL: consultar datos ficticios desde Kali

Conecta el cliente `mariadb` o `mysql` de Kali a `192.168.56.1:3307` usando el usuario `consultor_demo` y la contraseña ficticia que aparece en [GUIA_KALI.md](GUIA_KALI.md). Ejecuta `SHOW TABLES;` y `SELECT id,empresa,estado FROM proveedores ORDER BY id;`. El usuario solo tiene permiso de lectura y las tres filas son inventadas.

El colector registra conexión y SQL ejecutado sin guardar la contraseña. La primera consulta genera **Consulta a datos ficticios**; el panel debe mostrar el evento `mysql.query` y la alerta. Esa regla no rota SSH: el MTD automático actúa sobre el gateway SSH.

## 5. Mostrar la rotación MTD del gateway SSH

1. Antes de generar una alerta, ejecuta en Kali `nmap -sV -p 2201-2203 192.168.56.1` y anota qué puerto ofrece SSH. El puerto puede variar entre demostraciones.
2. En el panel abre **Defensa MTD** y deja visible el puerto activo, la política y el historial de decisiones.
3. Inicia una sesión Cowrie con credenciales inventadas: el acceso al shell señuelo crea una alerta inmediata. Con la política adaptativa activa, el controlador solicita la rotación; espera el estado **Aplicada** y explica el cambio anterior → nuevo. Una alerta en enfriamiento puede no crear otra orden.
4. Repite el escaneo y comprueba que el nuevo puerto muestra SSH y el anterior deja de dar el saludo SSH.

El relé consulta el estado vigente al gateway y publica solo el puerto SSH activo. Después de una rotación, `nmap` debe mostrar el puerto nuevo con SSH y el anterior debe dejar de aceptar conexiones. Por el firewall de Windows, Kali puede reportar el anterior como **filtered**, no necesariamente **closed**. El estado **Aplicada** y el cambio de puerto son la evidencia del MTD; la IP de Kali no cambia y no se bloquea en general. Las sesiones abiertas antes de rotar pueden continuar.
## 6. Explicar el resultado

- El panel es el observador: las pruebas salen de ventanas externas y pasan por el señuelo, el colector, Redis, el analizador y PostgreSQL antes de llegar al panel.
- SSH genera una alerta inmediata cuando Cowrie acepta una sesión en el shell señuelo; también tiene reglas para conexiones repetidas y autenticaciones fallidas. La aceptación de Cowrie no valida credenciales reales. Web alerta ante intentos de login y MySQL alerta ante fallos de autenticación o la primera consulta ficticia.
- La respuesta MTD automática disponible es para el gateway SSH. Las alertas web y MySQL quedan registradas y su decisión no debe presentarse como un cambio automático de esos servicios.
- Registrar una empresa crea su espacio y una cuenta. Después registras su agente, generas una credencial y ejecutas el instalador descargado del panel, tal como se explica en la sección 7.

## Si una alerta no aparece

1. Comprueba que estás en **Laboratorio local**, que el panel indica **En vivo** y que el intento se hizo contra el puerto correcto.
2. Espera unos segundos; los colectores leen sus registros de manera periódica. Usa **Actualizar datos** y revisa que los filtros correspondan al sensor.
3. Comprueba si ya hubo una alerta de la misma regla y origen durante la ventana configurada. Si es así, espera a que venza la ventana para repetir la alerta.
4. Revisa los servicios y sus registros, por ejemplo: `docker compose logs --tail 30 analyzer`, `docker compose logs --tail 30 collector-web` o `docker compose logs --tail 30 collector-bd`.
5. Para SSH, comprueba la cantidad de conexiones y consulta la decisión en **Defensa MTD**. Si la sesión del panel caducó, inicia sesión de nuevo.

Los resultados de las verificaciones anteriores y las capturas ya incorporadas se conservan en el documento Proyecto.docx. Las pruebas de la exposición se inician manualmente desde ventanas externas.


## 7. Instalar un agente para una empresa

Este procedimiento instala un agente y un señuelo web independiente en el mismo Docker Desktop que DeceptionNet central. Incluye MTD web manual con dos puertos. No instala SSH o MySQL remotos ni despliega en otra computadora.

1. Inicia DeceptionNet central y entra al panel como administrador.
2. En Empresas, pulsa Registrar empresa. Escribe un nombre (por ejemplo, Empresa Andina), un usuario administrador único (por ejemplo, admin_andina) y una contraseña de al menos 12 caracteres; confírmala y guarda. Usa una contraseña propia y no la proyectes. El usuario solo admite letras, números y guion bajo. Si ya tienes la empresa, usa esa sin crear otra.
3. Guarda el usuario y la contraseña: sirven para entrar al panel de esta empresa. Registrar la empresa no crea tráfico ni instala su agente. Pulsa Gestionar agentes en su tarjeta.
4. Escribe el nombre del agente (por ejemplo, Servidor Andina) y pulsa Registrar agente.
5. Elige la vigencia y pulsa Generar credencial. Guarda el valor en privado; solo se muestra en ese momento. Pulsa Ya la guardé · Ocultar antes de proyectar el panel. Esta credencial es para el programa agente; no es la contraseña del usuario del panel.
6. Pulsa Descargar instalador. En PowerShell, entra en la carpeta donde se descargó el archivo. Por ejemplo, si está en Descargas:

   ```powershell
   cd "$env:USERPROFILE\Downloads"
   ```

7. Ejecuta el archivo descargado, sustituyendo ID por el número real de su nombre. Si el navegador añadió un sufijo al archivo, usa su nombre exacto:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\Instalar-agente-ID.ps1
   ```

8. Elige un puerto base libre: 8090 para el primer agente reserva **8090 y 8091**. Para otro usa 8092, que reserva **8092 y 8093**. Ambos puertos de cada pareja deben estar libres. Pega la credencial cuando se solicite; no se mostrará en pantalla. El instalador crea DeceptionNet-agente-ID junto al archivo descargado e inicia sus servicios Docker. La primera instalación necesita descargar la imagen de Python.
9. En Gestionar agentes, espera a ver Operativo, el sensor web y el último puerto informado en MTD web de esta empresa. La consulta se actualiza cada diez segundos. Al instalar por primera vez el puerto activo es el base; después de una rotación y un reinicio puede ser el segundo. Consulta el panel antes de probar.
10. Cierra la sesión del admin del laboratorio y entra con el usuario y la contraseña de la empresa. También puedes abrir una ventana de incógnito para conservar ambas sesiones separadas. En el encabezado debe aparecer la empresa correcta. La cuenta del laboratorio puede gestionar agentes, pero sus gráficos siguen mostrando el laboratorio: no son los eventos de esta empresa.
11. Abre Actividad en vivo y anota el último evento o la hora. En otra ventana ejecuta una sola solicitud al puerto activo. Si es 8090:

```powershell
curl.exe --max-time 5 http://127.0.0.1:8090/prueba-clase
```

12. Debe responder `Servicio de laboratorio`. Espera unos segundos y observa el nuevo evento del sensor web del agente. Para hacer diez solicitudes, ejecuta ese mismo comando diez veces tú mismo, con flecha arriba y Enter. No uses un bucle. Si cambiaste el puerto, sustituye 8090 por el acceso activo.
13. La regla remota inicial requiere diez solicitudes del mismo origen en 300 segundos, salvo cambios en las variables del analizador central. Al llegar al umbral, debe aparecer una alerta de múltiples conexiones web. Pulsa Ver alertas: el aviso desaparece, pero la alerta permanece guardada en el historial. Abre su detalle y explica cantidad, ventana y sensor. La configuración de alertas del laboratorio no modifica esta regla remota.

También puedes abrir la URL del señuelo en otro navegador y actualizarla manualmente. El navegador puede pedir recursos adicionales, como el icono, y generar más de una solicitud; usa curl.exe si quieres contar una por una. Este señuelo de empresa cuenta solicitudes HTTP; el formulario Web del laboratorio cuenta intentos de acceso. La dirección de origen registrada puede ser una dirección interna de Docker o del gateway: no identifica por sí sola a una persona.

Para actualizar un agente instalado antes de la fase 6, vuelve a descargar su instalador y ejecútalo desde la misma carpeta, con su credencial vigente y el mismo puerto base. Conserva su carpeta y volúmenes para mantener registros y cola. Si la credencial se perdió, genera otra y úsala al reinstalar. No necesitas crear una empresa nueva.

Para administrar la instalación, abre PowerShell dentro de DeceptionNet-agente-ID:

```powershell
docker compose logs --tail 30 agente
docker compose stop
docker compose up -d
```

El primer comando muestra el diagnóstico; el segundo detiene los servicios y el tercero los inicia. Si renuevas la credencial, vuelve a ejecutar el instalador con la nueva: reiniciará el agente para usarla. No compartas la carpeta .secrets. No uses docker compose down -v para detenerlo: borraría sus registros y cola.

Sin comunicación durante 30 segundos el panel indica Sin contacto reciente. Operativo significa que el agente informó un ciclo correcto y hay contacto reciente; no garantiza una conexión permanente. Si el archivo de registros se cambia o se reduce, el agente pide revisión para no omitir datos silenciosamente.

## 8. Cambiar manualmente el MTD de una empresa

1. Entra como administrador de la empresa, abre Empresas, pulsa Gestionar agentes y busca MTD web de esta empresa. También puede hacerlo el administrador del laboratorio.
2. Anota el último acceso activo. Para un agente instalado con base 8090, verás 8090 y 8091. Abre una PowerShell aparte y prueba el acceso activo con curl.exe, como en la sección anterior.
3. Pulsa Cambiar a este puerto en el acceso alternativo. El panel registra una solicitud: todavía no significa que el cambio haya ocurrido.
4. Espera a que el historial diga Aplicada. La consulta de órdenes se actualiza cada cinco segundos y la información del agente cada diez. El agente abre el candidato, comprueba el señuelo y después cierra el puerto anterior para conexiones nuevas.
5. Prueba las dos direcciones desde PowerShell, una por una. Si cambiaste de 8090 a 8091:

```powershell
curl.exe --max-time 5 http://127.0.0.1:8090/prueba-anterior
curl.exe --max-time 5 http://127.0.0.1:8091/prueba-nueva
```

6. El primero debe fallar; el segundo debe responder Servicio de laboratorio y generar un evento de la misma empresa. No debería cambiar el laboratorio ni el agente de otra empresa. Para volver, solicita el puerto anterior y espera otra confirmación.
7. Explica el resultado: cambió el acceso al señuelo; no se bloqueó de forma general la IP. Las conexiones ya abiertas pueden terminar. El puerto elegido se conserva al reiniciar normalmente el agente con su volumen de estado.

**Estados que puedes ver:** Pendiente de entrega significa que el agente todavía no recibió la orden; Esperando confirmación indica que ya se entregó. Aplicada confirma el resultado comunicado por el agente. Puerto anterior conservado indica que falló la comprobación del nuevo camino. Fallida indica que no se pudo realizar la acción. Caducada sin entregar significa que pasaron 60 segundos sin entrega y no se ejecutará. Sin confirmación significa que hubo entrega pero falta un resultado: reconecta el agente y revisa ambos accesos antes de sacar conclusiones.

El MTD web por empresa es **manual** en esta fase: una alerta no rota sus puertos automáticamente. El MTD automático descrito en la sección 5 corresponde exclusivamente al gateway SSH del laboratorio.

## 9. Comprobar que las empresas están separadas

1. Desde el admin del laboratorio crea una segunda empresa con otro usuario. Registra e instala su agente usando la pareja 8092 y 8093, si está libre. Sigue la sección 7.
2. Abre una sesión de Empresa Andina en el navegador normal y la de la segunda empresa en incógnito. Comprueba el nombre del encabezado en ambas. Elige Actividad en vivo en las dos.
3. Envía una solicitud al acceso activo de Andina. Debe aparecer en Andina y no en la segunda empresa. Envía otra al acceso de la segunda y verifica el resultado inverso. Compara las horas nuevas, no solo los totales históricos.
4. Cambia el MTD de Andina siguiendo la sección 8. Comprueba que el acceso activo de la segunda empresa sigue respondiendo. Las órdenes y credenciales se administran por agente.
5. Para mostrar una interrupción de envío, abre PowerShell en la carpeta de Andina y ejecuta `docker compose stop agente`. Después de 30 segundos el panel debe indicar Sin contacto reciente. En esta versión el agente también aloja el gateway: sus dos accesos web estarán fuera de servicio mientras esté detenido; no esperes nuevos eventos de ese señuelo durante esa parada.
6. Ejecuta `docker compose start agente`, espera el estado Operativo y vuelve a enviar una solicitud al último puerto activo. Debe llegar a la misma empresa. El segundo agente no debe verse afectado.

La cola del agente conserva los eventos pendientes si se interrumpe su envío. Al recuperar una conexión válida, reintenta y confirma la recepción antes de retirarlos. No edites ni borres sus archivos de registro o estado para simular esa interrupción.

## 10. Detener, reanudar y resolver problemas

**Carpeta correcta:** los comandos docker compose actúan sobre la carpeta actual. DeceptionNet_Dia1 administra el servidor central y los tres señuelos del laboratorio. DeceptionNet-agente-ID administra únicamente ese agente y su señuelo web.

- Para detener un agente: entra en su carpeta y ejecuta `docker compose stop`. Para reanudarlo: `docker compose up -d`.
- Para detener el central: entra en DeceptionNet_Dia1 y ejecuta `docker compose stop`. Para reanudar: `docker compose up -d`; luego comprueba los agentes. Detén primero los agentes y después el central al terminar la exposición.
- Para conservar datos no uses `docker compose down -v` ni elimines volúmenes. No borres .env ni .secrets: contienen configuración y credenciales de tu instalación.
- Si el instalador dice puerto ocupado, elige otra pareja consecutiva libre. No uses 8091 como base de otro agente si ya reservaste 8090 y 8091.
- Si no aparece MTD web, descarga otra vez el instalador actualizado, ejecútalo en la misma ubicación y espera un contacto correcto.
- Si dice Sin credencial vigente, genera otra credencial y vuelve a ejecutar el instalador con ella. Revocar o renovar invalida la anterior; no significa que Docker haya detenido el señuelo.
- Si el agente no comunica, revisa `docker compose logs --tail 30 agente` desde su carpeta y `docker compose ps`. El servidor central debe estar iniciado en el mismo Docker Desktop. No compartas tokens, contraseñas ni archivos .secrets.
- Si ves eventos pero no otra alerta, revisa umbral, ventana, origen, filtros y deduplicación. Espera la ventana completa desde la última actividad antes de repetir una demostración limpia. No hace falta borrar registros.
- Si un cambio MTD no se aplica, consulta su estado y detalle. Si el señuelo no está funcionando, inicia sus servicios y vuelve a comprobar; no presentes una solicitud pendiente como protección ya aplicada.
- Si SSH falla, comprueba cuál puerto muestra el saludo OpenSSH en `nmap` y usa ese puerto en el comando de la sección 2. Si MySQL falla, confirma que el cliente `mariadb` o `mysql` está instalado en Kali y que `canary-bd` está saludable.

## 11. Orden sugerido para exponer

1. Explica qué son evento, alerta y MTD, y muestra las ventanas del panel y de pruebas.
2. Con la cuenta del laboratorio, configura los umbrales y realiza SSH, Web y MySQL manualmente. En cada caso muestra el evento y después la alerta.
3. Muestra la rotación del gateway SSH, su resultado y la prueba del puerto anterior y el nuevo.
4. Registra una empresa, explica su cuenta y su agente; la instalación inicial puede tardar mientras Docker descarga la imagen. Puedes dejar un agente previamente instalado para no depender de esa descarga durante la clase.
5. Entra con la cuenta de la empresa, envía solicitudes desde otra ventana y muestra su alerta web.
6. Cambia manualmente su MTD, prueba ambos puertos y, si tienes tiempo, demuestra la separación con la segunda empresa.

La demostración acredita el funcionamiento de este prototipo local. La empresa nueva tiene un señuelo HTTP; los tres servicios SSH, Web y MySQL pertenecen al laboratorio. La instalación en equipos de otras empresas y los adaptadores SSH/MySQL remotos quedan como ampliaciones futuras.
