$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$hostOnly = Get-NetIPAddress -IPAddress '192.168.56.1' -ErrorAction SilentlyContinue
if (-not $hostOnly) {
    throw 'No se encontró 192.168.56.1 en Windows. Comprueba el adaptador Host-Only de VirtualBox antes de iniciar el relé.'
}

Write-Host 'Iniciando DeceptionNet y sus señuelos...' -ForegroundColor Cyan
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose no pudo iniciar el laboratorio.' }
docker compose ps

$listeners = @(Get-NetTCPConnection -State Listen -LocalAddress $hostOnly.IPAddress -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalPort -in @(2201, 2202, 2203, 8088, 3307) })
$sshListeners = @($listeners | Where-Object { $_.LocalPort -in @(2201, 2202, 2203) })
$staticReady = @($listeners.LocalPort | Sort-Object -Unique) -contains 8088 -and
    @($listeners.LocalPort | Sort-Object -Unique) -contains 3307
if ($staticReady -and $sshListeners.Count -eq 1 -and $listeners.Count -eq 3) {
    $relayPid = $listeners[0].OwningProcess
    $relayProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $relayPid"
    if ($relayProcess.CommandLine -match 'gateway[\\/]host_relay\.py' -and
        @($listeners | Where-Object { $_.OwningProcess -ne $relayPid }).Count -eq 0) {
        Write-Host "El relé Host-Only ya está activo; SSH se publica en :$($sshListeners[0].LocalPort)." -ForegroundColor Green
        return
    }
}
if ($listeners.Count -gt 0) {
    $busy = ($listeners | ForEach-Object { $_.LocalPort } | Sort-Object -Unique) -join ', '
    throw "Puertos Host-Only ya ocupados ($busy). Cierra el relé anterior o identifica el proceso antes de continuar."
}

Write-Host 'Servicios Docker iniciados. Mantén esta ventana abierta para conservar la IP de Kali.' -ForegroundColor Green
Write-Host 'El relé solo escucha en 192.168.56.1. Pulsa Ctrl+C para detener el relé al terminar.' -ForegroundColor DarkCyan
py -3 .\gateway\host_relay.py
if ($LASTEXITCODE -ne 0) { throw 'El relé de Kali terminó con error.' }
