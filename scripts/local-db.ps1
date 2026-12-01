param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$data = Join-Path $repo '.pg-local'
if (-not (Test-Path (Join-Path $PostgresBin 'initdb.exe'))) { throw 'Pass -PostgresBin with your PostgreSQL bin directory.' }
if (-not (Test-Path (Join-Path $data 'PG_VERSION'))) {
  $passwordFile = [IO.Path]::GetTempFileName()
  try {
    [IO.File]::WriteAllText($passwordFile, "localdev")
    & "$PostgresBin\initdb.exe" -D $data -U frequency --auth=scram-sha-256 "--pwfile=$passwordFile" -E UTF8
    if ($LASTEXITCODE) { throw 'Could not initialize the local development database.' }
  } finally { Remove-Item -LiteralPath $passwordFile -ErrorAction SilentlyContinue }
}
& "$PostgresBin\pg_ctl.exe" -D $data status | Out-Null
if ($LASTEXITCODE) {
  & "$PostgresBin\pg_ctl.exe" -D $data -l (Join-Path $data 'server.log') -o '-h 127.0.0.1 -p 55432' -w start
  if ($LASTEXITCODE) { throw 'Check the local database log and port 55432.' }
}
$previous = $env:PGPASSWORD
try {
  $env:PGPASSWORD = 'localdev'
  foreach ($name in @('frequency','frequency_test','frequency_bench')) {
    $exists = & "$PostgresBin\psql.exe" -h 127.0.0.1 -p 55432 -U frequency -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='$name'"
    if ($LASTEXITCODE) { throw 'Could not connect to local PostgreSQL.' }
    if ($exists -ne '1') {
      & "$PostgresBin\createdb.exe" -h 127.0.0.1 -p 55432 -U frequency $name
      if ($LASTEXITCODE) { throw 'Could not create the local development database.' }
    }
  }
} finally { $env:PGPASSWORD = $previous }
