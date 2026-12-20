# Conexión de empresas y agentes

## Situación actual

El administrador puede registrar empresas, agentes y credenciales. El ingreso TLS /v2 autentica las credenciales de agentes registrados y recibe eventos del señuelo HTTP remoto. El mecanismo A/B anterior se conserva por compatibilidad. Los tres señuelos locales pertenecen al laboratorio y no deben atribuirse a una empresa distinta sin conectar sus propios sensores.

## Fases de implementación

1. **Identidad y aislamiento.** Asociar cada agente a una empresa y preparar el almacenamiento de credenciales como huellas, con vencimiento y revocación. Una credencial no puede pertenecer a un agente de otra empresa. Esta fase prepara los datos; todavía no conecta agentes.
2. **Registro desde el panel.** Permitir que un administrador autorizado registre un agente, genere su credencial una sola vez, consulte su estado y la revoque. Validar permisos y guardar auditoría sin registrar la credencial.
3. **Ingreso y envío seguro.** Adaptar el ingreso TLS para identificar la empresa desde la credencial del agente, validar sus sensores y recibir eventos sin aceptar que el remitente elija otra empresa. Manejar reconexión y duplicados.
4. **Instalación y observación.** Preparar instrucciones y configuración para desplegar el agente con los señuelos soportados. Mostrar conexión, última comunicación, sensores y errores en el panel sin afirmar que un agente está conectado antes de recibir una señal real.
5. **Pruebas de extremo a extremo.** Comprobar con dos empresas que cada una recibe únicamente sus eventos, que las credenciales revocadas o inválidas no funcionan y que los eventos sobreviven a interrupciones. Verificar alertas y la experiencia de demostración manual.
6. **MTD web manual por agente.** Completada para agentes registrados e instalados en el mismo Docker Desktop: órdenes aisladas, firmadas, con vencimiento, confirmación y conservación del acceso anterior si falla el nuevo. El mecanismo A/B se conserva por compatibilidad.

## Estado de la fase 1

La fase 1 está completada como base interna. La migración `024_identidad_agentes.sql` crea la tabla de credenciales vinculada a la empresa y al agente. El módulo `agentes/identidad.py` permite emitir secretos aleatorios de 256 bits, guardar solo su huella SHA-256, identificar al agente desde una credencial vigente y revocar la credencial únicamente para el agente y la empresa correspondientes. Las operaciones usan la transacción de quien las llama.

Se comprobó el aislamiento con dos empresas temporales, además de la expiración, la revocación, los secretos inválidos y la negación de acceso a la tabla para roles de servicio existentes; las pruebas se revirtieron. En esa etapa no se habilitó acceso de servicios; las fases 2 y 3 añadieron los permisos restringidos, la pantalla de emisión y el ingreso autenticado descritos abajo.


## Estado de la fase 2

Completada: en Empresas, el administrador del laboratorio puede abrir Gestionar agentes para cualquier organización visible. Un administrador de empresa solo puede gestionar agentes de su propia empresa. La versión vigente utiliza únicamente el rol administrador.

1. Seleccionar Gestionar agentes en la tarjeta de la empresa.
2. Introducir un nombre y pulsar Registrar agente.
3. Elegir la vigencia de la credencial entre 1 y 365 días (30 por defecto).
4. Pulsar Generar credencial y guardarla en un lugar privado. Se muestra únicamente en la respuesta de emisión; al cerrar la sección no se recupera.
5. Usar Renovar credencial si se pierde o necesita reemplazarse. Renovar revoca las credenciales anteriores de ese agente.
6. Usar Revocar para invalidar una credencial sin generar otra.

La migración 025_gestion_agentes autoriza a la API a registrar agentes, insertar huellas y consultar solo los metadatos de las credenciales. No permite leer las huellas. Cada consulta y modificación se limita a la empresa autorizada y se audita sin guardar el secreto. Registrar un agente y emitir su credencial no lo instala ni envía eventos por sí solo. La fase 3 añadió el ingreso autenticado y el cliente; la instalación guiada corresponde a la fase 4.

Se verificaron creación, nombres duplicados, validación de vigencia, permisos de administrador, rechazo de usuarios sin permisos y usuarios anónimos, aislamiento entre empresas, renovación, revocación y ausencia de secretos en listados y auditoría. La prueba de navegador comprobó el flujo de registro, emisión, ocultación y revocación. Los datos temporales se retiraron.


## Estado de la fase 3

Completada para el señuelo HTTP remoto existente. El ingreso TLS acepta las credenciales de los agentes registrados mediante /v2/identidad y /v2/eventos. La empresa y el sensor web se asignan en el servidor a partir de la credencial vigente. No se permite que un lote indique otra empresa, otro sensor ni tipos de evento arbitrarios. Cada agente recibe un sensor agente-ID-web y los identificadores de origen se separan por agente.

El cliente envio.py conserva los pendientes y la posición de lectura en SQLite, exige un certificado TLS válido, reintenta tras errores y solo elimina pendientes después de recibir confirmación. La cola se vincula al agente y al archivo para evitar reasignaciones entre empresas. Si el archivo se reduce o se reemplaza, requiere revisión y no omite registros silenciosamente. Los envíos confirmados no significan que el análisis haya terminado: primero ingresan a Redis y después se guardan en PostgreSQL.

La API informa la última comunicación autenticada y el panel la consulta cada diez segundos. Una fecha de contacto no equivale a conexión permanente. Las reglas remotas vigentes agrupan solicitudes HTTP; los umbrales configurables de los tres honeypots locales siguen perteneciendo al laboratorio.

Se comprobaron TLS, credenciales inválidas y expiradas, revocación, rechazo de campos ajenos, reenvíos sin duplicados, generación de alertas, aislamiento RLS entre dos empresas y recuperación de una cola tras una interrupción. Se retiraron únicamente los datos temporales de las pruebas. La fase 4 añadió la instalación local del señuelo HTTP; los adaptadores adicionales siguen fuera del alcance actual y el MTD remoto dinámico sigue pendiente de la fase 6.


## Estado de la fase 4

Completada para instalar el señuelo web soportado en el mismo Docker Desktop que DeceptionNet central. Desde Gestionar agentes se descarga un instalador PowerShell específico para el agente. El archivo no contiene credenciales: las solicita de forma oculta al ejecutarse. Genera una carpeta independiente con Docker Compose, el cliente, el señuelo HTTP, el certificado público y las instrucciones. Cada agente usa su propio proyecto Docker, cola y registros; el usuario elige un puerto web libre publicado únicamente en 127.0.0.1.

El panel muestra los sensores registrados, la última comunicación autenticada, la vigencia de la credencial y los estados operativo, pendiente, sin contacto reciente o requiere revisión. El agente comunica errores mediante códigos acotados, sin enviar secretos ni contenido de los registros. Tras 30 segundos sin comunicación el contacto se considera antiguo; el panel consulta cada 10 segundos.

Se probó el instalador descargado con PowerShell, la conexión TLS, una visita real desde el host al señuelo y la llegada del evento a la empresa. También se verificaron la descarga desde el navegador, el rechazo de acceso a otra empresa, el reporte de un archivo inválido y el estado de contacto antiguo. Las empresas, contenedores, volúmenes y eventos de prueba se retiraron.

Alcance: un señuelo HTTP por agente en este equipo. Instalar en otro equipo requiere preparar conectividad y certificados adecuados; SSH y MySQL remotos requieren sus adaptadores. Estas ampliaciones no forman parte del instalador actual. Los tres honeypots locales y el MTD del laboratorio conservan su funcionamiento.


## Estado de la fase 5

Completada el 14 de noviembre de 2026 para el despliegue local soportado: dos empresas con sus agentes y señuelos HTTP independientes, instalados mediante los paquetes descargados del panel.

| Comprobación | Resultado observado |
| --- | --- |
| Dos empresas simultáneas | Cada una recibió 10 eventos y una alerta al alcanzar su umbral. |
| Avisos en tiempo real | Cada sesión recibió solo los avisos del sensor de su empresa. Ver alertas abrió la lista y retiró el aviso. |
| Separación por API | Consultar un evento ajeno devolvió 404; gestionar agentes de otra empresa devolvió 403; consultar agentes sin sesión devolvió 401. |
| Corte en un agente | A perdió contacto con el ingreso; B siguió recibiendo eventos. El panel marcó el contacto de A como antiguo. |
| Recuperación | Al reconectar A llegaron sus tres registros pendientes, sin duplicados. |
| Revocación | Dos nuevas visitas a A no se recibieron mientras su credencial estuvo revocada. B siguió funcionando. |
| Renovación | Con una nueva credencial y reinicio mediante el instalador, A recuperó ambos registros pendientes. |
| Deduplicación de alertas | Al finalizar, A tenía 15 eventos y B tenía 12; ambas conservaban una sola alerta dentro de la ventana. |

No se encontraron fallos en estos escenarios ni se necesitaron cambios de código para superarlos. Al terminar se retiraron las empresas, cuentas, sesiones, registros, credenciales, sensores, entradas Redis, contenedores, volúmenes e imágenes de prueba. Los resultados de esta fase no acreditan despliegues fuera de este equipo, sensores SSH/MySQL remotos, pruebas de carga ni MTD dinámico por empresa; este último se implementó después, en la fase 6.

## Estado de la fase 6

Completada el 14 de noviembre de 2026 dentro del alcance local. La migración 028 añade órdenes por empresa y agente, con clave de idempotencia y vencimiento de 60 segundos. El panel permite elegir entre dos accesos HTTP publicados en localhost. El instalador reserva el puerto base y el siguiente (por ejemplo, 8090 y 8091); un agente anterior necesita volver a descargar y ejecutar su instalador.

El ingreso TLS entrega únicamente órdenes de la identidad autenticada y firma su contenido. El agente valida firma, identidad, catálogo y plazo; abre el puerto candidato y comprueba la salud del señuelo antes de cerrar el anterior. SQLite conserva el resultado y el acceso seleccionado, y reintenta la confirmación sin ejecutar dos veces la orden. El panel distingue pendiente, entregada, aplicada, fallida, revertida, caducada sin entregar y entrega sin confirmación. Consulta órdenes cada cinco segundos; muestra el último puerto informado por el agente.

Validación: instalación mediante el paquete descargado, cambio desde Chrome, cierre del acceso anterior y respuesta del nuevo; diez solicitudes reales después de rotar produjeron diez eventos y una alerta de la empresa temporal. Se verificaron permisos, rechazo de puerto ajeno al catálogo, separación por empresa, idempotencia, conservación del puerto tras reiniciar, reversión ante un señuelo detenido y descarte de una orden vencida sin entregar. Las pruebas de lógica comprobaron firma alterada, identidad ajena, vencimiento y pérdida de ACK sin reejecución. Se retiraron los datos, servicios y volúmenes temporales; no se borraron empresas del usuario.

El MTD de empresa es manual y solo HTTP. No incorpora automatización por alerta, adaptadores SSH/MySQL remotos ni instalación en otra computadora. Las rotaciones automáticas del gateway SSH local permanecen separadas. Cambiar de puerto no bloquea toda la IP. El agente también aloja su gateway: al detenerlo se interrumpe ese acceso web. La guía completa de demostración se entrega en GUIA_PRESENTACION_EXTERNA.md y Guia_DeceptionNet_Demostracion.pdf.
