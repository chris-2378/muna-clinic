# Adds (or replaces) SUPABASE_DB_URL and, optionally, SUPABASE_SERVICE_ROLE_KEY in
# muna-clinic/.env.local from hidden (non-echoing) input. Values are never printed.
# Run from the muna-clinic folder:
#   powershell -ExecutionPolicy Bypass -File scripts/set-env-db.ps1
#
# SUPABASE_DB_URL is a direct Postgres connection (full database rights) used
# only by developer tools (SQL, migrations, type generation). Both values are
# server-only: never prefix them with NEXT_PUBLIC_, never commit them.

$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
$target = Join-Path $projectDir '.env.local'

if (-not (Test-Path $target)) {
    Write-Host '.env.local not found. Create it first (see .env.example).' -ForegroundColor Red; exit 1
}
$lines = Get-Content $target
$urlLine = $lines | Where-Object { $_ -match '^NEXT_PUBLIC_SUPABASE_URL=' } | Select-Object -First 1
if ($urlLine -notmatch 'https://([a-z0-9-]+)\.supabase\.co') {
    Write-Host 'NEXT_PUBLIC_SUPABASE_URL in .env.local is missing or not a supabase.co URL.' -ForegroundColor Red; exit 1
}
$ref = $Matches[1]

function Read-Hidden([string]$prompt) {
    $secure = Read-Host -Prompt $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)).Trim() }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

Write-Host "Project: $ref. Input is hidden: nothing appears as you paste."
Write-Host '1) Dashboard > Connect > Session pooler. Copy the URI and replace [YOUR-PASSWORD] with the database password.'
$db = Read-Hidden 'Database connection string'
Write-Host '2) Optional: Project Settings > API Keys > Secret key (sb_secret_...). Press Enter to skip.'
$secret = Read-Hidden 'Secret key'

$problems = @()
if ($db -notmatch '^postgres(ql)?://') { $problems += 'The connection string should start with postgresql://' }
if ($db -match 'YOUR-PASSWORD') { $problems += 'Replace [YOUR-PASSWORD] with the database password' }
if ($db -notmatch [regex]::Escape($ref)) { $problems += "The connection string is not for project $ref" }
if ($db -match '@db\.[a-z0-9-]+\.supabase\.co') { $problems += 'This is the Direct connection (IPv6 only, unreachable here). Use Connect > Session pooler' }
if ($db -match '\s') { $problems += 'The connection string contains spaces or line breaks' }
if ($secret -and $secret -notmatch '^sb_secret_') { $problems += 'The secret key should start with sb_secret_ (not the publishable key)' }
if ($problems.Count -gt 0) {
    Write-Host 'Not written. Problems found:' -ForegroundColor Red
    $problems | ForEach-Object { Write-Host " - $_" }
    exit 1
}

$kept = $lines | Where-Object { $_ -notmatch '^SUPABASE_DB_URL=' -and $_ -notmatch '^# Server only: direct database connection' }
if ($secret) {
    $kept = $kept | Where-Object { $_ -notmatch '^SUPABASE_SERVICE_ROLE_KEY=' -and $_ -notmatch '^# Server only: secret key' }
}
$add = @('# Server only: direct database connection for dev tools (SQL, migrations, types). Never NEXT_PUBLIC_.', "SUPABASE_DB_URL=$db")
if ($secret) {
    $add += @('# Server only: secret key. Never NEXT_PUBLIC_, never in browser code.', "SUPABASE_SERVICE_ROLE_KEY=$secret")
}
$content = (@($kept) + $add) -join "`n"
[IO.File]::WriteAllText($target, $content + "`n", (New-Object Text.UTF8Encoding $false))
$db = $null; $secret = $null; $content = $null
Write-Host "Saved to .env.local for project $ref (values not shown)." -ForegroundColor Green
