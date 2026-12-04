# Writes muna-clinic/.env.test.local (git-ignored) for the SEPARATE test project,
# from hidden (non-echoing) input. Values are never printed. Run in your own terminal:
#   powershell -ExecutionPolicy Bypass -File scripts/set-env-test.ps1   (from the muna-clinic folder)

$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
$target = Join-Path $projectDir '.env.test.local'
$mainEnv = Join-Path $projectDir '.env.local'

if (Test-Path $target) {
    $answer = Read-Host ".env.test.local already exists. Overwrite it? (yes/no)"
    if ($answer -ne 'yes') { Write-Host 'Cancelled; nothing changed.'; exit 0 }
}

function Read-Hidden([string]$prompt) {
    $secure = Read-Host -Prompt $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)).Trim() }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

Write-Host 'TEST project values only (NOT the main Muna Clinic project). Input is hidden.'
$url    = Read-Hidden 'Test project URL (https://<ref>.supabase.co)'
$pub    = Read-Hidden 'Test project Publishable key'
$secret = Read-Hidden 'Test project Secret key'
$db     = Read-Hidden 'Test project database connection string (Connect > Session pooler URI, with password filled in)'

$problems = @()
if ($url -notmatch '^https://([a-z0-9-]+)\.supabase\.co/?$') { $problems += 'URL should look like https://<project-ref>.supabase.co' }
$ref = $Matches[1]
if ($pub -notmatch '^sb_publishable_') { $problems += 'Publishable key should start with sb_publishable_' }
if ($secret -notmatch '^sb_secret_') { $problems += 'Secret key should start with sb_secret_' }
if ($db -notmatch '^postgres(ql)?://') { $problems += 'Connection string should start with postgresql://' }
elseif ($ref -and $db -notmatch [regex]::Escape($ref)) { $problems += 'Connection string does not mention the same project ref as the URL' }
if ($db -match '\[YOUR-PASSWORD\]') { $problems += 'Replace [YOUR-PASSWORD] in the connection string with the database password' }
foreach ($v in @($url, $pub, $secret, $db)) { if ($v -match '\s') { $problems += 'A value contains spaces or line breaks.'; break } }

if (Test-Path $mainEnv) {
    $mainUrl = (Get-Content $mainEnv | Where-Object { $_ -match '^NEXT_PUBLIC_SUPABASE_URL=' }) -replace '^NEXT_PUBLIC_SUPABASE_URL=', ''
    if ($mainUrl -and ($mainUrl.TrimEnd('/').ToLower() -eq $url.TrimEnd('/').ToLower())) {
        $problems += 'This is the MAIN project URL. Use the separate test project.'
    }
}

if ($problems.Count -gt 0) {
    Write-Host 'Not written. Problems found:' -ForegroundColor Red
    $problems | Sort-Object -Unique | ForEach-Object { Write-Host " - $_" }
    exit 1
}

$content = @(
    '# SEPARATE TEST Supabase project. NEVER commit (git-ignored). Never the main project.'
    "MUNA_TEST_SUPABASE_URL=$($url.TrimEnd('/'))"
    "MUNA_TEST_PUBLISHABLE_KEY=$pub"
    "MUNA_TEST_SECRET_KEY=$secret"
    "MUNA_TEST_DB_URL=$db"
) -join "`n"
[IO.File]::WriteAllText($target, $content + "`n", (New-Object Text.UTF8Encoding $false))
$url = $null; $pub = $null; $secret = $null; $db = $null; $content = $null
Write-Host ".env.test.local written (values not shown)." -ForegroundColor Green
