# DeceptionNet

DeceptionNet es un laboratorio académico que registra interacciones con señuelos SSH, web y MySQL y muestra eventos, alertas y decisiones MTD en un panel local.

## Uso diario

1. Abre Docker Desktop.
2. Desde esta carpeta ejecuta `docker compose up -d`.
3. Abre [el panel](http://127.0.0.1:8081) e inicia sesión con tus credenciales existentes.
4. Sigue la [guía de presentación desde ventanas externas](GUIA_PRESENTACION_EXTERNA.md): las interacciones se ejecutan manualmente en PowerShell o en un navegador y el panel las muestra en vivo.

## Documentación

- [Instalación y arranque](INICIO_Y_DEMO.md): requisitos, preparación inicial y servicios.
- [Arquitectura](ARQUITECTURA.md): componentes, redes y agentes.
- [Plan de agentes por empresa](PLAN_AGENTES_EMPRESAS.md): fases, alcance y estado de la conexión de agentes.
- [Guía completa en PDF](Guia_DeceptionNet_Demostracion.pdf): pruebas manuales de los tres señuelos, creación de empresas, instalación de agentes y MTD.
- `Proyecto.docx`, ubicado en la carpeta superior: informe con resultados y capturas incrustadas.

Las contraseñas, certificados y configuraciones locales se conservan en `.env` y `.secrets`. PostgreSQL y Redis guardan sus datos en volúmenes Docker. La aplicación es un prototipo académico local: registrar una empresa no instala automáticamente su agente. Descarga y ejecuta su instalador para conectar un señuelo HTTP con MTD manual de dos puertos. El MTD automático del laboratorio afecta al gateway SSH; el puerto directo 2222 permanece disponible.
