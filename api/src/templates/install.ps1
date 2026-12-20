[CmdletBinding()]
param([int]$Port=8090,[string]$CredentialFile,[switch]$PrepareOnly)
$ErrorActionPreference='Stop'
if ($Port -lt 1024 -or $Port -gt 65534) { throw 'El puerto debe estar entre 1024 y 65534.' }
$manualPort=$PSBoundParameters.ContainsKey('Port')
function Test-DnFreePair([int]$Base) {
 $first=$null
 $next=$null
 try {
  $first=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Base)
  $first.Server.ExclusiveAddressUse=$true
  $first.Start()
  $next=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,($Base+1))
  $next.Server.ExclusiveAddressUse=$true
  $next.Start()
  return $true
 } catch [Net.Sockets.SocketException] { return $false }
 finally {
  if ($next) { $next.Stop() }
  if ($first) { $first.Stop() }
 }
}
function Write-DnPorts([int]$Base) {
 [IO.File]::WriteAllText((Join-Path $installRoot '.env'),"WEB_PORT=$Base`nWEB_PORT_ALT=$($Base+1)`n",$utf8)
}
$packageJson=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__PACKAGE__'))
$package=$packageJson | ConvertFrom-Json
$installRoot=Join-Path $PSScriptRoot 'DeceptionNet-agente-__AGENT__'
if (Test-Path -LiteralPath $installRoot) {
 if ((Get-Item -LiteralPath $installRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'La carpeta no puede ser un enlace.' }
}
New-Item -ItemType Directory -Force -Path $installRoot | Out-Null
$secretRoot=Join-Path $installRoot '.secrets'
if (Test-Path -LiteralPath $secretRoot) {
 if ((Get-Item -LiteralPath $secretRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'La carpeta de credenciales no puede ser un enlace.' }
}
New-Item -ItemType Directory -Force -Path $secretRoot | Out-Null
if ($CredentialFile) { $credential=(Get-Content -Raw -LiteralPath $CredentialFile).Trim() }
else {
 $secure=Read-Host 'Pega la credencial de este agente (no se muestra)' -AsSecureString
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 try {$credential=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
}
if ($credential -cnotmatch '^dnag_[A-Za-z0-9_-]{43}$') {throw 'Credencial inválida. Genérala desde el panel.'}
$utf8=New-Object Text.UTF8Encoding($false)
foreach ($entry in $package.PSObject.Properties) {
 if ($entry.Name -notin @('compose.yaml','Dockerfile','envio.py','senuelo.py','gateway.py','mtd_remoto.py','ca.crt','.gitignore','LEEME.txt')) {throw 'Archivo inesperado en el paquete'}
 $file=Join-Path $installRoot $entry.Name
 if ((Test-Path -LiteralPath $file) -and ((Get-Item -LiteralPath $file).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'El archivo de destino no puede ser un enlace.'}
 [IO.File]::WriteAllText($file,[string]$entry.Value,$utf8)
}
$tokenPath=Join-Path $secretRoot 'agent_token'
if ((Test-Path -LiteralPath $tokenPath) -and ((Get-Item -LiteralPath $tokenPath).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'El archivo de credencial no puede ser un enlace.'}
[IO.File]::WriteAllText($tokenPath,$credential,$utf8)
Remove-Variable credential
Write-Host "Configuración preparada en: $installRoot"
if ($PrepareOnly) { Write-DnPorts $Port; return }
Push-Location $installRoot
$mutex=[Threading.Mutex]::new($false,'Local\DeceptionNet-AgentInstall-Ports')
$locked=$false
try {
 docker info --format '{{.ServerVersion}}'
 if ($LASTEXITCODE -ne 0) {throw 'Abre Docker Desktop y vuelve a ejecutar el instalador.'}
 docker network inspect deceptionnet_agentes --format '{{.Name}}'
 if ($LASTEXITCODE -ne 0) {throw 'Inicia primero DeceptionNet central en este mismo Docker Desktop.'}
 try {$locked=$mutex.WaitOne([TimeSpan]::FromMinutes(4))}
 catch [Threading.AbandonedMutexException] {$locked=$true}
 if (-not $locked) {throw 'Hay otro instalador de agentes en curso. Inténtalo cuando termine.'}
 $prefer=0
 $running=@(docker compose ps --status running -q agente)
 if ($LASTEXITCODE -ne 0) {throw 'No se pudo verificar el estado de este agente en Docker.'}
 if ($running.Count -eq 1) {
  $bound=docker inspect --format '{{json .NetworkSettings.Ports}}' $running[0]
  if ($LASTEXITCODE -eq 0 -and $bound) {
   $map=$bound | ConvertFrom-Json
   if ($map.'2301/tcp'.Count -eq 1 -and $map.'2302/tcp'.Count -eq 1) {
    $candidate=[int]$map.'2301/tcp'[0].HostPort
    if ($candidate -ge 1024 -and $candidate -le 65534 -and [int]$map.'2302/tcp'[0].HostPort -eq ($candidate+1)) {$prefer=$candidate}
   }
  }
 }
 if ($manualPort) { $candidates=@($Port) }
 else {
  $available=@(8090..8998 | Where-Object {($_ % 2) -eq 0 -and $_ -ne $prefer})
  $candidates=if ($prefer) { @($prefer)+$available } else { $available }
 }
 $started=$false
 foreach ($pick in $candidates) {
  if ($pick -ne $prefer -and -not (Test-DnFreePair $pick)) {continue}
  Write-DnPorts $pick
  Write-Host "Puertos seleccionados para este agente: $pick y $($pick+1)."
  $output=@(& { $ErrorActionPreference='Continue'; docker compose up -d --build 2>&1 })
  $code=$LASTEXITCODE
  if ($code -eq 0) { $started=$true; $Port=$pick; break }
  $log=($output | ForEach-Object { [string]$_ }) -join "`n"
  if (-not $manualPort -and $log -match 'port is already allocated|address already in use|ports are not available|only one usage|failed to bind') {
   Write-Host "La pareja $pick/$($pick+1) se ocupó. Buscando la siguiente libre."
   continue
  }
  $output | ForEach-Object { Write-Host ([string]$_) }
  throw 'No se inició el agente. Revisa el mensaje de Docker.'
 }
 if (-not $started) {throw 'No hay una pareja de puertos libre para este agente. Detén un agente que no uses o revisa Docker.'}
 docker compose restart agente
 if ($LASTEXITCODE -ne 0) {throw 'No se pudo reiniciar el agente con la credencial indicada.'}
 Write-Host "Servicios iniciados. Accesos MTD: http://127.0.0.1:$Port y http://127.0.0.1:$($Port+1). Consulta el activo en el panel."
 Write-Host 'Para liberar los puertos, entra a la carpeta mostrada y ejecuta: docker compose stop'
} finally {
 if ($locked) {$mutex.ReleaseMutex()}
 $mutex.Dispose()
 Pop-Location
}
