# DeceptionNet

DeceptionNet es un laboratorio académico que registra interacciones con señuelos SSH, web y MySQL y muestra eventos, alertas y decisiones MTD en un panel local.

## Uso diario

1. Abre Docker Desktop.
2. Desde esta carpeta ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\iniciar_laboratorio_kali.ps1` y deja abierta esa ventana mientras pruebas desde Kali. El script inicia Docker y el relé Host-Only que conserva la IP de origen detrás de Docker Desktop.
3. Abre [el panel](http://127.0.0.1:8081) e inicia sesión con tus credenciales existentes.
4. Sigue la [guía para atacar los señuelos desde Kali](GUIA_KALI.md) o la [guía completa de presentación](GUIA_PRESENTACION_EXTERNA.md). Kali llega a los señuelos únicamente por la red Host-Only.

## Documentación

- [Instalación y arranque](INICIO_Y_DEMO.md): requisitos, preparación inicial y servicios.
- [Pruebas desde Kali Linux](GUIA_KALI.md): reconocimiento y conexiones manuales a SSH, web y MySQL ficticio; incluye límites de MTD.
- [Arquitectura](ARQUITECTURA.md): componentes, redes y agentes.
- [Plan de agentes por empresa](PLAN_AGENTES_EMPRESAS.md): fases, alcance y estado de la conexión de agentes.
- [Guía completa en PDF](Guia_DeceptionNet_Demostracion.pdf): pruebas manuales de los tres señuelos, creación de empresas, instalación de agentes y MTD.
- `Proyecto.docx`, ubicado en la carpeta superior: informe con resultados y capturas incrustadas.

Las contraseñas, certificados y configuraciones locales se conservan en `.env` y `.secrets`. PostgreSQL y Redis guardan sus datos en volúmenes Docker. La aplicación es un prototipo académico local: registrar una empresa no instala automáticamente su agente. Descarga y ejecuta su instalador para conectar un señuelo HTTP con MTD manual de dos puertos. El MTD automático del laboratorio afecta al gateway SSH. Cowrie no publica el puerto 2222 en el host; para Kali se entra por el puerto activo del gateway entre 2201 y 2203.
