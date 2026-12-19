[CmdletBinding()]
param([int]$Port=8090,[string]$CredentialFile,[switch]$PrepareOnly)
$ErrorActionPreference='Stop'
if ($Port -lt 1024 -or $Port -gt 65534) { throw 'El puerto debe estar entre 1024 y 65534.' }
if (-not $PSBoundParameters.ContainsKey('Port') -and -not $PrepareOnly) {
 $choice=Read-Host 'Puerto web libre para este agente (Enter = 8090; reserva también el siguiente; otro agente puede usar 8092)'
 if ($choice) { $Port=[int]$choice }
 if ($Port -lt 1024 -or $Port -gt 65534) { throw 'Puerto fuera del rango permitido.' }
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
[IO.File]::WriteAllText((Join-Path $installRoot '.env'),"WEB_PORT=$Port`nWEB_PORT_ALT=$($Port+1)`n",$utf8)
Write-Host "Configuración preparada en: $installRoot"
if ($PrepareOnly) { return }
Push-Location $installRoot
try {
 docker info --format '{{.ServerVersion}}'
 if ($LASTEXITCODE -ne 0) {throw 'Abre Docker Desktop y vuelve a ejecutar el instalador.'}
 docker network inspect deceptionnet_agentes --format '{{.Name}}'
 if ($LASTEXITCODE -ne 0) {throw 'Inicia primero DeceptionNet central en este mismo Docker Desktop.'}
 docker compose up -d --build
 if ($LASTEXITCODE -ne 0) {throw 'No se inició el agente. Revisa el error; si el puerto está ocupado, elige otro.'}
 docker compose restart agente
 if ($LASTEXITCODE -ne 0) {throw 'No se pudo reiniciar el agente con la credencial indicada.'}
 Write-Host "Servicios iniciados. Puertos MTD: http://127.0.0.1:$Port y http://127.0.0.1:$($Port+1). Consulta el activo en el panel."
 Write-Host 'En el panel revisa Gestionar agentes. Si no hay contacto, ejecuta: docker compose logs --tail 30 agente'
} finally { Pop-Location }
