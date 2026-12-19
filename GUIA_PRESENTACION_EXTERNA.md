# Guía completa para probar DeceptionNet

Esta guía muestra cómo iniciar cada interacción desde PowerShell o desde un navegador y observar en el panel los eventos y las alertas reales. Trabaja únicamente con los señuelos locales del proyecto. No hay botones que generen las pruebas en el panel.

## Qué hace el proyecto

DeceptionNet es un laboratorio académico de ciberseguridad defensiva. Ejecuta servicios señuelo (honeypots), registra interacciones manuales, aplica reglas para convertir ciertos eventos en alertas y presenta el recorrido en un panel. Su propósito es que puedas demostrar cómo se observa y responde a una actividad sospechosa en un entorno controlado.

En el laboratorio local hay tres señuelos: SSH con Cowrie, un formulario web y un servicio que simula el saludo y la autenticación de MySQL. Al crear una empresa en el panel, se provisiona su cuenta y espacio separado. Al registrar e instalar su agente, se añade un señuelo HTTP de esa empresa y un canal para llevar sus eventos al servidor central.

## Cómo funciona

```text
Prueba manual desde PowerShell o navegador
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
3. Envía manualmente pruebas SSH, Web y MySQL desde PowerShell o desde otra pestaña. Observa primero el evento y luego la alerta.
4. Enseña una rotación MTD del gateway SSH y verifica el resultado en los puertos.
5. En **Empresas**, registra una cuenta nueva y su agente. Descarga y ejecuta el instalador con la credencial de agente.
6. Inicia sesión con la cuenta de esa empresa, envía solicitudes HTTP al puerto activo desde otra ventana y observa su actividad y alerta.
7. Solicita el MTD manual de esa empresa, prueba el puerto anterior y el nuevo, y explica los límites actuales.

## Qué permite esta versión

| Área | Disponible ahora | Límite que conviene explicar |
| --- | --- | --- |
| Laboratorio | Señuelos SSH, Web y MySQL; umbrales editables y alertas | Las pruebas se hacen contra servicios locales del laboratorio |
| MTD del laboratorio | Rotación automática o manual del gateway SSH | La entrada directa SSH por 2222 sigue activa |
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

Necesitas Docker Desktop en ejecución, PowerShell, un navegador y Python para el intento MySQL. Ejecuta `python --version`; si no está disponible, usa `py` si está instalado o instala Python antes de la exposición. Cada comando de prueba de esta guía produce una interacción; tú decides cuándo repetirlo. Las comprobaciones de salud internas del agente no producen ataques ni eventos del señuelo web de empresa.

## 1. Preparar las ventanas

1. Inicia Docker Desktop y espera a que esté listo.
2. Abre PowerShell y ejecuta:

   ```powershell
   $proyecto = Join-Path $env:USERPROFILE 'Desktop\BRUCE 7MO SEMESTRE'
   $proyecto = Join-Path $proyecto 'APLICACIONES DISTRIBUIDAS\PARCIAL 2\DeceptionNet_Dia1'
   Set-Location -LiteralPath $proyecto
   docker compose up -d
   docker compose ps
   ```

3. Comprueba que `cowrie`, `canary-web`, `canary-bd`, sus colectores, `analyzer`, `gateway`, `controlador`, `api` y `panel` estén en ejecución. `postgres` y `redis` deben indicar `healthy`.
4. Abre [el panel](http://127.0.0.1:8081), entra con tu usuario **admin** y tu contraseña habitual, y selecciona **Monitoreo en vivo**.
5. Pulsa **Presentar**. Coloca el panel en una mitad de la pantalla y PowerShell en la otra. En Windows puedes usar la tecla de Windows junto con las flechas izquierda y derecha.
6. En **Del primer contacto a la respuesta**, sigue las etapas de origen, señuelo, análisis, alerta y respuesta. El selector permite volver a una alerta reciente; sus botones muestran el evento, la alerta y el historial MTD asociados.
7. En el panel observa las tres tarjetas: muestran el último evento y la última alerta **históricos**. Anota la hora o el número de la última alerta antes de comenzar. El aviso **Alerta nueva · En vivo** aparecerá cuando llegue una alerta nueva mientras el panel está conectado.

Las sesiones del panel duran diez minutos. Si caduca, vuelve a iniciar sesión. La etiqueta **En vivo** indica que el canal y las consultas están disponibles; ante una interrupción el panel puede consultar periódicamente y muestra su estado.

### Configurar cuándo se generan las alertas

En **Monitoreo en vivo → Configurar alertas**, el administrador del laboratorio puede definir, para SSH, Web y MySQL, la cantidad mínima y la ventana en segundos. Por ejemplo, establece Web y MySQL en **3 intentos en 300 segundos**, pulsa **Guardar reglas** y realiza cada intento manualmente. El contador agrupa por señuelo y origen: los eventos que ya estén dentro de la ventana pueden contar. La configuración guardada se aplica a los próximos eventos sin reiniciar el sistema. Tras una alerta, la misma regla y origen no producen otra alerta durante esa ventana; los eventos se siguen registrando. Para empezar la demostración desde cero, espera a que pasen la ventana configurada y la deduplicación de la alerta anterior. Los usuarios analistas pueden consultar las reglas, pero no modificarlas.

## 2. SSH: conexiones desde PowerShell

**Objetivo:** mostrar conexiones repetidas a Cowrie y la detección de un umbral.

1. Mantén abierto el panel en **Monitoreo en vivo** y usa la ventana de PowerShell abierta en la carpeta del proyecto.
2. Ejecuta una vez:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\pruebas\conexion_ssh.ps1
   ```

3. Verás `Conexion manual recibida: SSH-...`. Cada ejecución abre y cierra **una** conexión: no introduce contraseñas.
4. Para repetirla tú mismo, pulsa la flecha **↑** y luego **Enter**. Hazlo hasta completar la cantidad configurada de conexiones dentro de su ventana. El valor inicial es diez en 300 segundos. Espera a que termine cada ejecución antes de iniciar la siguiente.
5. Mira el panel: aparecerán eventos de conexión o cierre de sesión. Al alcanzarse el umbral configurado de conexiones del mismo origen, debería aparecer **Alerta nueva · Múltiples conexiones SSH**. La tarjeta SSH actualizará también su última alerta.
6. Pulsa **Ver alertas** o entra en **Actividad en vivo → Alertas**, filtra **SSH · Cowrie** y abre la alerta. Revisa el identificador, el origen, la cantidad y la ventana.
7. Abre **Defensa MTD** y busca la decisión por el mismo identificador de alerta. Si se creó una acción, espera su resultado y comprueba el puerto anterior y el nuevo. Una decisión puede quedar en enfriamiento o sin rotación; solo el estado **aplicada** confirma el cambio.

**Para repetir:** el detector agrupa por sensor, origen y procedencia, y evita otra alerta de la misma regla y origen durante la ventana. Si acabas de hacer la prueba, espera a que transcurra la ventana configurada antes de repetirla desde ese mismo origen. Los eventos de cierre pueden hacer que el número total de eventos suba más de diez.

**Límite de MTD:** las conexiones de la prueba entran directamente por el puerto local `2222`. MTD cambia el puerto del gateway entre `2201`, `2202` y `2203`; el puerto directo `2222` permanece disponible. Una rotación no implica que todo acceso al señuelo quede bloqueado.

### Opcional: enseñar comandos dentro de Cowrie

En PowerShell ejecuta:

```powershell
ssh -o UserKnownHostsFile=NUL -o StrictHostKeyChecking=no `
  -p 2222 usuario_prueba@127.0.0.1
```

Si solicita contraseña, escribe una **inventada solo para esta prueba**. La configuración del señuelo puede aceptar o rechazarla; no uses credenciales reales. Si entra, escribe `whoami`, después `pwd` y finalmente `exit`. En **Actividad en vivo → Eventos**, filtra **SSH · Cowrie** y busca **Comando registrado: whoami** y **Comando registrado: pwd**. El panel muestra el comando registrado; la contraseña no se muestra en él.

## 3. Web: intento desde otra pestaña del navegador

**Objetivo:** mostrar que una visita y un intento de inicio de sesión son eventos distintos.

1. Mantén el panel visible y abre otra ventana o pestaña en [http://127.0.0.1:8088](http://127.0.0.1:8088).
2. La visita a la página señuelo puede generar eventos de solicitud o redirección. Una visita por sí sola no activa la nueva regla de intento de acceso.
3. En el formulario, escribe un usuario y una contraseña **ficticios** y pulsa el botón de acceso. Nunca uses tus credenciales reales: el honeypot puede guardar lo introducido en sus registros locales.
4. Repite el envío manualmente hasta alcanzar la cantidad de intentos Web configurada dentro de su ventana. Tras unos segundos debería aparecer **Alerta nueva · Intento de acceso web**, y la tarjeta Web mostrará el evento y la alerta correspondientes.
5. Abre **Ver alertas** en la tarjeta Web y después el detalle de la alerta. La regla dispara al alcanzar la cantidad configurada de intentos de acceso al formulario señuelo; requiere contexto y no demuestra por sí misma un ataque externo real.

Si necesitas una alternativa desde PowerShell, este comando envía **un** formulario con datos ficticios al mismo señuelo local:

```powershell
curl.exe -i -X POST --data "username=usuario_prueba&password=clave_ficticia" `
  http://127.0.0.1:8088/index.html
```

Una repetición desde el mismo origen dentro de la ventana configurada registra el evento, pero puede no generar otra alerta debido a la deduplicación.

## 4. MySQL: intento desde PowerShell

**Objetivo:** hacer un intento ficticio de autenticación contra el servicio de base de datos simulado.

1. En la ventana de PowerShell, con la carpeta del proyecto como ubicación actual, ejecuta una vez:

   ```powershell
   python .\pruebas\intento_mysql_manual.py
   ```

2. El guion se conecta exclusivamente a `127.0.0.1:3307`, lee el saludo MySQL y envía un usuario ficticio **sin contraseña**. Debería mostrar que el acceso fue rechazado. Cada ejecución es un intento; no contiene un bucle automático.
3. Repite el comando manualmente hasta alcanzar la cantidad de intentos MySQL configurada dentro de su ventana. En el panel aparecerán los eventos y, al alcanzar el umbral, la **Alerta nueva · Intento de acceso MySQL**.
4. En la tarjeta MySQL pulsa **Ver alertas**, abre el detalle y muestra la hora, el origen y la regla. La regla genera una alerta al alcanzar la cantidad configurada de intentos de autenticación al señuelo; no se accede a una base de datos real.

Al igual que en Web, los intentos posteriores del mismo origen dentro de la ventana se registran, pero no necesariamente generan una nueva alerta. Espera a que pase la ventana configurada para repetir la alerta desde ese origen.

## 5. Cambiar el MTD: automático o manual

El MTD de este laboratorio cambia el puerto del **gateway SSH** entre `2201`, `2202` y `2203`. En **Defensa MTD** puedes ver la política configurada, el puerto actual, las decisiones y las acciones. El panel muestra el resultado registrado: **solicitada** o **en proceso** no equivalen a **aplicada**.

### Rotación automática

1. Entra como administrador al **Laboratorio local** y abre **Defensa MTD**. Comprueba que el modo configurado sea `adaptativa`.
2. Realiza manualmente las conexiones SSH necesarias para alcanzar el umbral configurado, como se explica en la sección 2. Cuando se genere la alerta, el controlador evaluará si corresponde una rotación; considera, entre otros factores, el sensor y el período de espera entre acciones.
3. Busca la decisión por el número de alerta. Si hay una acción, espera a que figure **aplicada** y muestra los puertos anterior y nuevo. También puedes seleccionar esa alerta en **Monitoreo en vivo** y seguir sus cinco etapas. Si indica **enfriamiento**, **sin acción**, **fallida** o **revertida**, explica ese resultado; no presentes el cambio como aplicado.
4. Si el modo no es `adaptativa`, antes de la exposición abre el archivo de configuración local:

   ```powershell
   notepad .env
   ```

   Busca `MTD_POLITICA` y deja la línea `MTD_POLITICA=adaptativa`; si no existe, añádela. Guarda y cierra el editor. El archivo contiene secretos, así que no lo proyectes ni compartas. Después aplica la configuración a ambos servicios:

   ```powershell
   docker compose up -d --force-recreate controlador api
   ```

   Espera a que arranquen, vuelve a cargar el panel y, si es necesario, inicia sesión otra vez. Las alertas Web y MySQL no rotan automáticamente sus servicios: esta política actúa sobre el gateway SSH.

### Rotación manual

1. Inicia sesión como administrador en **Laboratorio local** y entra en **Defensa MTD**.
2. En **Solicitar rotación manual**, elige uno de los puertos disponibles diferente del puerto actual, escribe un motivo de al menos cuatro caracteres y confirma la solicitud.
3. Consulta el historial y espera hasta ver **aplicada**. Comprueba que el puerto actual haya cambiado. Si figura otro estado, muestra ese estado y su detalle.

Puedes solicitar una rotación manual aunque `adaptativa` siga activa. Si quieres que durante la exposición las rotaciones sean **solo manuales**, cambia en `.env` la línea a `MTD_POLITICA=estatica` y vuelve a ejecutar `docker compose up -d --force-recreate controlador api`. Para reactivar las decisiones automáticas por alerta, vuelve a poner `adaptativa` y recrea ambos servicios del mismo modo. La interfaz no tiene un interruptor para cambiar esa política.

**Qué se bloquea:** una rotación aplicada deja de ofrecer el puerto anterior en el gateway y activa el nuevo. No establece un bloqueo general de la IP: el acceso directo a Cowrie por `2222` sigue disponible. Por eso no se debe afirmar que el atacante quedó bloqueado por completo.

### Verificar el puerto SSH anterior y el nuevo

Anota ambos puertos antes y después del cambio. En otra ventana ejecuta este comando, sustituyendo 2201 por el puerto que quieres comprobar:

```powershell
ssh -o ConnectTimeout=5 -o UserKnownHostsFile=NUL `
  -o StrictHostKeyChecking=no -p 2201 usuario_prueba@127.0.0.1
```

En el puerto activo debe comenzar el diálogo SSH o pedir contraseña; usa una ficticia o cancela con Ctrl+C. En el puerto anterior debe fallar una conexión nueva después de una rotación aplicada. Una sesión ya abierta puede continuar. Esta comprobación también puede registrar actividad, así que hazla después de explicar el conteo de alertas.

## 6. Explicar el resultado

- El panel es el observador: las pruebas salen de ventanas externas y pasan por el señuelo, el colector, Redis, el analizador y PostgreSQL antes de llegar al panel.
- SSH usa una regla de conexiones repetidas; Web y MySQL alertan al alcanzar su cantidad configurada de intentos de autenticación al servicio señuelo. Una alerta es una señal para revisar, no una prueba automática de un ataque externo real.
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
- Si el script SSH falla por ruta, vuelve a la carpeta DeceptionNet_Dia1 y usa el comando exacto de la sección 2. Si falla MySQL por Python, prueba `py .\pruebas\intento_mysql_manual.py` cuando el lanzador py esté disponible.

## 11. Orden sugerido para exponer

1. Explica qué son evento, alerta y MTD, y muestra las ventanas del panel y de pruebas.
2. Con la cuenta del laboratorio, configura los umbrales y realiza SSH, Web y MySQL manualmente. En cada caso muestra el evento y después la alerta.
3. Muestra la rotación del gateway SSH, su resultado y la prueba del puerto anterior y el nuevo.
4. Registra una empresa, explica su cuenta y su agente; la instalación inicial puede tardar mientras Docker descarga la imagen. Puedes dejar un agente previamente instalado para no depender de esa descarga durante la clase.
5. Entra con la cuenta de la empresa, envía solicitudes desde otra ventana y muestra su alerta web.
6. Cambia manualmente su MTD, prueba ambos puertos y, si tienes tiempo, demuestra la separación con la segunda empresa.

La demostración acredita el funcionamiento de este prototipo local. La empresa nueva tiene un señuelo HTTP; los tres servicios SSH, Web y MySQL pertenecen al laboratorio. La instalación en equipos de otras empresas y los adaptadores SSH/MySQL remotos quedan como ampliaciones futuras.
