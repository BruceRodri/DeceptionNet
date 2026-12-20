# Laboratorio de DeceptionNet desde Kali Linux

Esta guía usa Kali como equipo de prueba y DeceptionNet como laboratorio defensivo en la máquina Windows. Ejecuta las pruebas únicamente contra la IP Host-Only indicada aquí.

## Topología y alcance

| Equipo o servicio | Dirección | Uso |
| --- | --- | --- |
| Windows (host) | `192.168.56.1` | Relé Host-Only que conserva la IP del cliente antes de Docker |
| Kali Linux (VM) | `192.168.56.102` | Equipo de prueba en VirtualBox Host-Only |
| Panel | `http://127.0.0.1:8081` en Windows | Observa eventos, alertas y MTD; no se publica a Kali |
| Portal señuelo | `http://192.168.56.1:8088` desde Kali | Portal ficticio de proveedores |
| Gateway SSH MTD | `192.168.56.1:2201`, `:2202` o `:2203` | Solo uno debe aceptar conexiones nuevas a la vez |
| MariaDB ficticio | `192.168.56.1:3307` | Base aislada `proveedor_demo` con tres filas inventadas |

La red de la VM debe tener un adaptador **Host-Only** conectado a `192.168.56.0/24`. Mantén la VM sin adaptador puente hacia Wi-Fi/Ethernet durante estas pruebas. Confirma que `192.168.56.1` pertenezca al adaptador Host-Only. Desde la carpeta del proyecto inicia `powershell -NoProfile -ExecutionPolicy Bypass -File .\iniciar_laboratorio_kali.ps1` y deja esa ventana abierta. El script inicia los contenedores, muestra su estado y mantiene el relé de origen activo. Si Docker ya está en marcha y solo falta el relé, ejecuta `py -3 .\gateway\host_relay.py` en una segunda ventana de PowerShell.

Abre el panel en Windows y déjalo visible junto a Kali. La dirección del panel es local al host; desde Kali se accede solo a los señuelos.

## 1. Reconocer los puertos publicados

En la terminal de Kali:

```bash
ip -brief address
nmap -sV -p 2201-2203,8088,3307 192.168.56.1
```

La IP de Kali debe estar en `192.168.56.0/24`. El escaneo consulta solamente los cinco puertos de este laboratorio. El puerto SSH que muestre `ssh`/OpenSSH es la entrada actual del gateway MTD; 8088 es el portal web y 3307 es MariaDB. Los puertos SSH alternativos pueden aparecer como `filtered` por el firewall de Windows; eso significa que Kali no recibe respuesta concluyente. Comprueba que solo el puerto activo acepte una conexión SSH.

Si la IP no coincide, detente y corrige el adaptador de red en VirtualBox antes de probar. No uses estos comandos contra otra IP.

## 2. SSH Cowrie: conexión y comandos escritos

1. En el panel de Windows abre **Monitoreo en vivo** y, si quieres ver una alerta tras pocos intentos, revisa el umbral SSH configurado.
2. En Kali conecta al puerto que `nmap` mostró abierto. Ejemplo si está activo 2201:

   ```bash
   ssh -p 2201 usuario_demo@192.168.56.1
   ```

3. Acepta la clave de host ficticia si SSH la solicita. Cowrie acepta la autenticación dentro de su sistema señuelo; usa solo un usuario y contraseña inventados. No uses credenciales personales. Al llegar al shell falso, DeceptionNet crea una alerta **Acceso aceptado al señuelo SSH** y el controlador adaptativo puede rotar el puerto del gateway. Esto no significa que Kali haya validado credenciales reales.
4. Dentro de la sesión falsa escribe comandos de exploración, por ejemplo:

   ```text
   whoami
   pwd
   ls -la
   cat /etc/passwd
   exit
   ```

Cowrie registra la conexión, los intentos de autenticación y los comandos enviados. La consola aparente es simulada y no ejecuta esos comandos en Windows. En la vista de actividad se deben mostrar las acciones del cliente; no presentes las respuestas del sistema falso como actividad del atacante.

En **Monitoreo en vivo**, la tarjeta **Del primer contacto a la respuesta** muestra el evento seleccionado. Cuando pertenece a Cowrie, debajo aparece **Sesión SSH desde Kali** con conexión, autenticación y comandos escritos en orden. La lista se actualiza mientras la sesión está activa. Muestra las entradas del cliente y no las respuestas de la consola falsa.

Si `ssh` avisa que cambió la clave del host después de una rotación, elimina solo la entrada de este host de laboratorio:

```bash
ssh-keygen -R '[192.168.56.1]:2201'
```

Sustituye `2201` por el puerto del aviso. Luego vuelve a conectar.

## 3. Portal web ficticio

1. En Kali abre el portal en `http://192.168.56.1:8088` y deja esa ventana junto al panel. El formulario puede probarse desde el navegador o con `curl`; ambos envían solicitudes HTTP reales al señuelo.
2. Para producir una alerta por intentos fallidos, configura **Web = 3 intentos en 300 segundos** en **Monitoreo en vivo → Configurar alertas**. En la terminal de Kali ejecuta:

   ```bash
   for i in 1 2 3; do
     printf 'Intento %s: ' "$i"
     curl -sS -o /dev/null -w 'HTTP %{http_code}\n' \
       --data-urlencode 'username=intruso' \
       --data-urlencode 'password=prueba-falsa' \
       http://192.168.56.1:8088/login
   done
   ```

   Kali debe mostrar tres respuestas `HTTP 401`. En el panel, filtra **Web** y confirma tres eventos `opencanary.http.3001` y la alerta **intento_acceso_web_local** con origen `192.168.56.102`. Si cambiaste la IP de la VM, confirma la dirección con `ip -brief address` y busca ese valor en el panel. Cada solicitud se registra, pero la contraseña no se guarda.
3. Para mostrar el portal ficticio después de aceptar credenciales señuelo, abre de nuevo la URL e ingresa:

   - Usuario: `proveedor_demo`
   - Contraseña: `Acceso-Lab-2026!`

El portal presenta datos inventados. El acceso correcto se registra como evento y activa la regla inmediata de credencial señuelo. La página de bienvenida no es una intrusión real a una empresa ni entrega datos reales. Para que se vea el recorrido durante la presentación, mantén abierta **Monitoreo en vivo** y selecciona la alerta nueva; revisa sensor, IP, evento y regla evaluada.

## 4. MySQL/MariaDB con datos ficticios

Primero verifica si Kali ya tiene un cliente compatible:

```bash
command -v mariadb || command -v mysql
```

Si `mariadb` está instalado, conéctate así (si solo existe `mysql`, reemplaza el nombre del ejecutable):

```bash
mariadb -h 192.168.56.1 -P 3307 -u consultor_demo -p proveedor_demo
```

Cuando aparezca `Enter password`, escribe:

```text
DeceptionNet-Lab-Only-2026!
```

Después ejecuta consultas normales de lectura:

```sql
SHOW TABLES;
SELECT id, empresa, estado FROM proveedores ORDER BY id;
exit
```

La respuesta contiene tres filas completamente ficticias. El usuario `consultor_demo` solo tiene permiso de lectura. El colector observa la conexión y la consulta SQL y el panel debe mostrar eventos MySQL. Si el cliente no está instalado, prepara el paquete `mariadb-client` en Kali antes de la exposición; no conectes la VM a una red pública durante la demostración.

La primera consulta a la tabla ficticia dentro de la ventana de deduplicación genera la alerta **Consulta a datos ficticios**. Las consultas siguientes se siguen registrando, pero no repiten la alerta durante esa ventana. Es una regla independiente del contador de autenticaciones MySQL y no solicita rotación SSH.

## 5. Ver el cambio de puerto MTD

El MTD cambia el puerto del gateway SSH entre `2201`, `2202` y `2203`. No cambia la IP del host, la IP de Kali ni el puerto interno de Cowrie. La acción solo se considera aplicada si el panel muestra el puerto anterior, el nuevo y el estado **aplicada**.

1. Guarda la salida de `nmap` de la sección 1: muestra el puerto abierto antes del cambio.
2. Desde el panel, abre **Defensa MTD**. Con la política adaptativa, el acceso aceptado al shell falso Cowrie genera una alerta inmediata y una orden de rotación, salvo que haya una acción en enfriamiento. También puedes generar conexiones hasta alcanzar el umbral configurado o solicitar la rotación manual.
3. Vuelve a ejecutar el mismo reconocimiento:

   ```bash
   nmap -sV -p 2201-2203 192.168.56.1
   ```

4. Compara las salidas: el puerto nuevo debe mostrar SSH y el anterior debe dejar de aceptar conexiones. En Kali el puerto anterior puede aparecer como `filtered` por el firewall de Windows, aunque el gateway ya no lo publique. Una sesión SSH abierta antes del cambio puede continuar hasta cerrarse.
5. Conecta al puerto nuevo y comprueba que Cowrie sigue recibiendo la conexión.

Si la acción está en **enfriamiento**, **solicitada**, **fallida** o **revertida**, todavía no hay un cambio que mostrar. Espera o revisa la causa en el detalle; no describas el puerto como rotado hasta ver **aplicada**. El indicador de éxito es que el servicio SSH pase al puerto nuevo y que el anterior deje de aceptar conexiones; `nmap` puede reportarlo como `filtered`.

## Qué demuestra y qué no

- En SSH, el relé Windows conserva la IP de Kali en una cabecera PROXY limitada al gateway del laboratorio y el colector la enlaza con la sesión Cowrie mediante el puerto TCP interno del proxy. En el panel debe verse la IP de la VM, por ejemplo `192.168.56.102`, nunca `172.27.0.1` como si fuera el atacante.
- En Web, el relé reemplaza cualquier `X-Forwarded-For` que mande el cliente y el portal confía en ese encabezado solo desde la IP configurada del gateway Docker. MariaDB acepta cabeceras PROXY solo desde esa misma dirección de proxy.
- SSH usa Cowrie, un señuelo interactivo que captura los comandos introducidos, no un servidor Windows vulnerable.
- Web es una aplicación ficticia que registra visita, usuario y resultado de autenticación; no guarda la contraseña enviada.
- MySQL es una instancia MariaDB aislada con datos ficticios, permisos de solo lectura y registro de consultas.
- Los eventos se recogen, pasan por Redis, se evalúan en el analizador y se guardan para el panel. El panel está en Windows, separado del equipo atacante.
- La rotación MTD afecta al gateway SSH. No equivale a bloquear Kali en el firewall ni a proteger una red de producción.
- La correlación de una campaña completa entre comandos SSH, token y consulta MySQL aún requiere un criterio de caso explícito; ver eventos de distintos sensores por sí solo no demuestra una relación causal.

## Si no aparece la actividad

En Windows revisa:

```powershell
docker compose ps
docker compose logs --tail 80 gateway collector collector-web collector-bd analyzer
```

Comprueba que el evento sea posterior al inicio de la prueba y que no estés filtrando otra empresa o sensor en el panel. Un aviso visible puede tardar unos segundos porque los colectores revisan sus registros periódicamente. No borres bases, volúmenes ni alertas para corregir una prueba.
