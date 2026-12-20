import fs from 'node:fs';
export function buildInstaller(tenant,agent){
 if(!/^[a-z0-9_]{1,80}$/.test(tenant)||!(/^[1-9][0-9]{0,18}$/.test(String(agent))))throw Error('IDENTIDAD_INVALIDA');
 const compose=`name: dn_agente_${agent}
services:
  senuelo:
    build: .
    command: ["python", "-u", "/app/senuelo.py"]
    volumes: ["registros:/registros"]
    networks: [local]
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    restart: unless-stopped
  agente:
    build: .
    command: ["python", "-u", "/app/envio.py"]
    ports: ["127.0.0.1:\${WEB_PORT:-8090}:2301", "127.0.0.1:\${WEB_PORT_ALT:-8091}:2302"]
    environment:
      MTD_ENABLED: "1"
      WEB_PORT_BASE: "\${WEB_PORT:-8090}"
      EXPECTED_TENANT_ID: ${JSON.stringify(tenant)}
      EXPECTED_AGENT_ID: "${agent}"
    volumes:
      - registros:/registros:ro
      - estado:/estado
      - ./.secrets/agent_token:/run/secrets/agent_token:ro
      - ./ca.crt:/run/secrets/agente_tls.crt:ro
    networks: [local, central]
    read_only: true
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    restart: unless-stopped
networks:
  local:
    driver: bridge
  central:
    external: true
    name: deceptionnet_agentes
volumes:
  registros:
  estado:
`;
 const files={
 'compose.yaml':compose,
 'Dockerfile':'FROM python:3.12-slim\nRUN groupadd -g 10001 agente && useradd -u 10001 -g 10001 -M agente && mkdir /estado /registros && chown 10001:10001 /estado /registros\nWORKDIR /app\nCOPY envio.py senuelo.py gateway.py mtd_remoto.py /app/\nUSER 10001:10001\n',
 'envio.py':fs.readFileSync('/opt/agent-client/envio.py','utf8'),
 'gateway.py':fs.readFileSync('/opt/agent-client/gateway.py','utf8'),
 'mtd_remoto.py':fs.readFileSync('/opt/agent-client/mtd_remoto.py','utf8'),
 'senuelo.py':fs.readFileSync('/opt/agent-client/senuelo.py','utf8'),
 'ca.crt':fs.readFileSync('/opt/agent-ca.crt','utf8'),
 '.gitignore':'.secrets/\n.env\n',
 'LEEME.txt':`DeceptionNet - agente ${agent}\nInstalación local en el mismo Docker Desktop que el servidor central.\nNo genera ataques. Abre manualmente la dirección web del puerto elegido.\nEn el panel entra con el usuario de la empresa ${tenant} y abre Actividad en vivo.\nCada visita al señuelo web genera una solicitud HTTP; el umbral remoto inicial es 10 solicitudes en 300 segundos (si no se cambió el entorno central).\nLos umbrales del laboratorio local no modifican esta regla remota.\n\nConsultar: docker compose logs --tail 30 agente\nDetener: docker compose stop\nReanudar: docker compose up -d\nActualizar credencial: vuelve a ejecutar el instalador con la nueva credencial y luego, desde esta carpeta, docker compose restart agente\nNo uses down -v: eliminaría la cola y los registros del agente.\nMantén .secrets privado. MTD manual disponible: el instalador asigna el primer par libre de puertos. Al detener el agente con docker compose stop, los puertos quedan disponibles. Consulta el acceso activo y solicita cambios en Empresas > Gestionar agentes. No bloquea IPs. No instala en otro equipo.\n`
 };
 return '\uFEFF'+fs.readFileSync(new URL('./templates/install.ps1',import.meta.url),'utf8').replace('__PACKAGE__',Buffer.from(JSON.stringify(files)).toString('base64')).replaceAll('__AGENT__',String(agent));
}
