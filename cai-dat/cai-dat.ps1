param(
    [string]$InstallRoot = (Join-Path $env:ProgramData 'KhongKhiHCM'),
    [int]$DbPortMoi = 5432,
    [int]$WebPort = 3000,
    [string]$PgService = 'KhongKhiHCMPostgreSQL',
    [string]$MatKhauPgCoSan = '',
    [switch]$BoQuaQuanTri,
    [switch]$KhongTaoLoiTat,
    [switch]$KhongMoTrinhDuyet
)

$AppName = 'KhongKhiHCM'
$TenHienThi = 'Chất lượng không khí TP.HCM'
$NodeMajor = 22
$MinNodeMajor = 18
$PgVersion = '16.9-1'
$PgMajorMoi = 16
$DbName = 'khong_khi_hcm_demo'
$DbUser = 'postgres'
$randomBytes = New-Object byte[] 32
$randomGenerator = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $randomGenerator.GetBytes($randomBytes) } finally { $randomGenerator.Dispose() }
$DbPassword = [Convert]::ToBase64String($randomBytes)
$LoginHint = 'Sử dụng tài khoản quản trị đã cấu hình.'
$BangDuAn = @('ranh_gioi', 'thong_so', 'lop_du_lieu', 'thong_ke_thang', 'o_luoi', 'gia_tri_luoi_nam', 'gia_tri_luoi_thang', 'nguoi_dung')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$DownloadDir = Join-Path $InstallRoot 'tai-ve'
$PgDir = Join-Path $InstallRoot 'pgsql'
$PgDataDir = Join-Path $InstallRoot 'pg-data'
$LogFile = Join-Path $ScriptDir 'cai-dat.log'
$Utf8 = New-Object Text.UTF8Encoding($false)

Start-Transcript -Path $LogFile -Append | Out-Null

function Write-Step($text) {
    Write-Host ''
    Write-Host "==> $text" -ForegroundColor Cyan
}

function Write-Ok($text) {
    Write-Host "    [OK] $text" -ForegroundColor Green
}

function Write-Warn($text) {
    Write-Host "    [!] $text" -ForegroundColor Yellow
}

function Stop-WithError($text) {
    Write-Host ''
    Write-Host "[LỖI] $text" -ForegroundColor Red
    Write-Host "Chi tiết được ghi trong: $LogFile" -ForegroundColor Red
    Stop-Transcript | Out-Null
    exit 1
}

function Update-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machinePath;$userPath"
}

function Test-PortListening($port) {
    $connection = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    return [bool]$connection
}

function Wait-Port($port, $seconds) {
    for ($i = 0; $i -lt $seconds; $i++) {
        if (Test-PortListening $port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Save-Download($urls, $target) {
    if (Test-Path $target) {
        Write-Ok "Đã có sẵn tệp $(Split-Path -Leaf $target), bỏ qua tải lại"
        return
    }
    foreach ($url in $urls) {
        try {
            Write-Host "    Đang tải: $url"
            Invoke-WebRequest -Uri $url -OutFile "$target.part" -UseBasicParsing
            Move-Item "$target.part" $target -Force
            Write-Ok "Tải xong $(Split-Path -Leaf $target)"
            return
        } catch {
            Write-Warn "Không tải được từ nguồn này: $($_.Exception.Message)"
            Remove-Item "$target.part" -ErrorAction SilentlyContinue
        }
    }
    throw "Không tải được $(Split-Path -Leaf $target). Kiểm tra kết nối Internet rồi chạy lại."
}

function Expand-Zip($zipPath, $destination) {
    New-Item -ItemType Directory -Force -Path $destination | Out-Null
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (Test-Path $tar) {
        & $tar -xf $zipPath -C $destination
        if ($LASTEXITCODE -eq 0) { return }
    }
    Expand-Archive -Path $zipPath -DestinationPath $destination -Force
}

function Copy-KhongGhiDe($source, $destination) {
    $soTep = 0
    if (-not (Test-Path $source)) { return 0 }
    Get-ChildItem $source -Recurse -File | ForEach-Object {
        $relative = $_.FullName.Substring($source.Length).TrimStart('\')
        $target = Join-Path $destination $relative
        if (-not (Test-Path $target)) {
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
            Copy-Item $_.FullName $target
            $soTep++
        }
    }
    return $soTep
}

function Invoke-Npm($arguments) {
    Push-Location $ProjectRoot
    try {
        & npm.cmd @arguments
        if ($LASTEXITCODE -ne 0) { throw "npm $($arguments -join ' ') trả về mã lỗi $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
}

function Invoke-PgQuery($port, $password, $database, $sql) {
    $script = @'
const { Client } = require('pg');
(async () => {
  const client = new Client({ host: '127.0.0.1', port: Number(process.env.SETUP_DB_PORT), user: process.env.SETUP_DB_USER, password: process.env.SETUP_DB_PASSWORD, database: process.env.SETUP_DB_NAME, connectionTimeoutMillis: 8000 });
  await client.connect();
  const result = await client.query(process.env.SETUP_SQL);
  console.log(JSON.stringify(result.rows));
  await client.end();
})().catch((error) => { console.error(error.code || error.message); process.exit(1); });
'@
    $env:SETUP_DB_PORT = "$port"
    $env:SETUP_DB_USER = $DbUser
    $env:SETUP_DB_PASSWORD = $password
    $env:SETUP_DB_NAME = $database
    $env:SETUP_SQL = $sql
    Push-Location $ProjectRoot
    try {
        $previous = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        $output = & node.exe -e $script 2>&1
        $code = $LASTEXITCODE
        $ErrorActionPreference = $previous
    } finally {
        Pop-Location
    }
    return @{ Code = $code; Output = ($output -join "`n") }
}

function Get-PgPortFromConf($dataDir) {
    $conf = Join-Path $dataDir 'postgresql.conf'
    if (Test-Path $conf) {
        $line = Select-String -Path $conf -Pattern '^\s*port\s*=\s*(\d+)' | Select-Object -Last 1
        if ($line) { return [int]$line.Matches[0].Groups[1].Value }
    }
    return 5432
}

function Start-PgThuCong($bin) {
    $arguments = @('-D', "`"$PgDataDir`"", '-l', "`"$(Join-Path $InstallRoot 'postgres.log')`"", 'start')
    Start-Process -FilePath (Join-Path $bin 'pg_ctl.exe') -ArgumentList $arguments -WindowStyle Hidden | Out-Null
}

function Find-PgCoSan {
    $services = Get-CimInstance Win32_Service -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -ne $PgService -and $_.PathName -match 'pg_ctl(\.exe)?"?\s+runservice' }
    foreach ($service in $services) {
        $bin = $null
        $data = $null
        if ($service.PathName -match '^"?(.+?pg_ctl\.exe)"?') { $bin = Split-Path -Parent $Matches[1] }
        if ($service.PathName -match '-D\s+"([^"]+)"') { $data = $Matches[1] } elseif ($service.PathName -match '-D\s+(\S+)') { $data = $Matches[1] }
        $port = if ($data) { Get-PgPortFromConf $data } else { 5432 }
        return @{ Service = $service.Name; State = $service.State; Bin = $bin; Port = $port }
    }
    if (Test-PortListening 5432) {
        $owner = (Get-NetTCPConnection -LocalPort 5432 -State Listen | Select-Object -First 1).OwningProcess
        $process = Get-Process -Id $owner -ErrorAction SilentlyContinue
        $bin = $null
        if ($process -and $process.Path -and $process.ProcessName -eq 'postgres') { $bin = Split-Path -Parent $process.Path }
        return @{ Service = $null; State = 'Running'; Bin = $bin; Port = 5432 }
    }
    return $null
}

function Get-PostgisZipUrl($major) {
    $baseUrl = "https://download.osgeo.org/postgis/windows/pg$major"
    $listing = (Invoke-WebRequest -Uri "$baseUrl/" -UseBasicParsing).Content
    $names = [regex]::Matches($listing, "postgis-bundle-pg$major-([0-9.]+)x64\.zip") | ForEach-Object { $_.Value } | Sort-Object -Unique
    if (-not $names) { throw "Không tìm thấy gói PostGIS cho PostgreSQL $major." }
    $latest = $names | Sort-Object { [version]([regex]::Match($_, '-([0-9.]+)x64').Groups[1].Value) } | Select-Object -Last 1
    return "$baseUrl/$latest"
}

function Install-PostgisVao($pgRoot, $major) {
    $url = Get-PostgisZipUrl $major
    $zipName = Split-Path -Leaf $url
    $zipPath = Join-Path $DownloadDir $zipName
    Save-Download @($url) $zipPath
    $extractDir = Join-Path $InstallRoot 'postgis-tam'
    Remove-Item $extractDir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host '    Đang giải nén PostGIS...'
    Expand-Zip $zipPath $extractDir
    $inner = Get-ChildItem $extractDir -Directory | Select-Object -First 1
    $soTep = 0
    foreach ($folder in 'bin', 'lib', 'share', 'gdal-data', 'utils') {
        $soTep += Copy-KhongGhiDe (Join-Path $inner.FullName $folder) (Join-Path $pgRoot $folder)
    }
    Remove-Item $extractDir -Recurse -Force -ErrorAction SilentlyContinue
    return $soTep
}

function Find-PgAdmin($extraRoots) {
    $candidates = @()
    foreach ($root in $extraRoots) { if ($root) { $candidates += (Join-Path $root 'pgAdmin 4\runtime\pgAdmin4.exe') } }
    $candidates += (Join-Path $env:ProgramFiles 'pgAdmin 4\runtime\pgAdmin4.exe')
    $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\pgAdmin 4\runtime\pgAdmin4.exe')
    Get-ChildItem (Join-Path $env:ProgramFiles 'PostgreSQL') -Directory -ErrorAction SilentlyContinue | ForEach-Object {
        $candidates += (Join-Path $_.FullName 'pgAdmin 4\runtime\pgAdmin4.exe')
    }
    foreach ($candidate in $candidates) { if (Test-Path $candidate) { return $candidate } }
    return $null
}

function Install-PgAdmin {
    $listing = (Invoke-WebRequest -Uri 'https://ftp.postgresql.org/pub/pgadmin/pgadmin4/' -UseBasicParsing).Content
    $latest = [regex]::Matches($listing, 'v(\d+\.\d+)/') | ForEach-Object { $_.Groups[1].Value } | Sort-Object { [version]$_ } -Unique | Select-Object -Last 1
    if (-not $latest) { throw 'Không xác định được phiên bản pgAdmin mới nhất.' }
    $fileName = "pgadmin4-$latest-x64.exe"
    $installer = Join-Path $DownloadDir $fileName
    Save-Download @("https://ftp.postgresql.org/pub/pgadmin/pgadmin4/v$latest/windows/$fileName") $installer
    Write-Host "    Đang cài pgAdmin $latest (khoảng 1-2 phút)..."
    $process = Start-Process $installer -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /ALLUSERS' -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Bộ cài pgAdmin trả về mã $($process.ExitCode)." }
}

function Add-PgAdminServer($pgAdminExe, $port) {
    $pgAdminRoot = Split-Path -Parent (Split-Path -Parent $pgAdminExe)
    $python = Join-Path $pgAdminRoot 'python\python.exe'
    $webDir = Join-Path $pgAdminRoot 'web'
    if (-not (Test-Path $python) -or -not (Test-Path (Join-Path $webDir 'setup.py'))) {
        Write-Warn 'Không tìm thấy công cụ dòng lệnh của pgAdmin, hãy thêm kết nối thủ công (xem HUONG-DAN-CAI-DAT.md)'
        return
    }
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $env:PYTHONUTF8 = '1'
    try {
        Push-Location $webDir
        & $python setup.py setup-db *> $null
        $dumpFile = Join-Path $InstallRoot 'pgadmin-hien-co.json'
        Remove-Item $dumpFile -ErrorAction SilentlyContinue
        & $python setup.py dump-servers $dumpFile *> $null
        if (Test-Path $dumpFile) {
            $hienCo = Get-Content $dumpFile -Raw -Encoding UTF8 | ConvertFrom-Json
            $tenHienCo = @($hienCo.Servers.PSObject.Properties | ForEach-Object { $_.Value.Name })
            if ($tenHienCo -contains $TenHienThi) {
                Write-Ok "pgAdmin đã có sẵn kết nối '$TenHienThi'"
                return
            }
        }
        $servers = @{ Servers = @{ '1' = [ordered]@{
            Name = $TenHienThi; Group = 'Servers'; Host = 'localhost'; Port = $port
            MaintenanceDB = $DbName; Username = $DbUser; SSLMode = 'prefer'
        } } }
        $serversFile = Join-Path $InstallRoot 'pgadmin-servers.json'
        [IO.File]::WriteAllText($serversFile, ($servers | ConvertTo-Json -Depth 5), $Utf8)
        $output = & $python setup.py load-servers $serversFile 2>&1
        if ($LASTEXITCODE -eq 0 -and ($output -join ' ') -match 'Added \d+ Server Group\(s\) and 1 Server') {
            Write-Ok "Đã tạo sẵn kết nối '$TenHienThi' trong pgAdmin (localhost:$port, tài khoản $DbUser)"
        } else {
            Write-Warn "Không tạo được kết nối trong pgAdmin: $($output -join ' '). Hãy thêm thủ công."
        }
    } finally {
        Pop-Location
        $ErrorActionPreference = $previous
    }
}

Write-Host '=============================================================' -ForegroundColor Cyan
Write-Host "  CÀI ĐẶT TỰ ĐỘNG $($TenHienThi.ToUpper())" -ForegroundColor Cyan
Write-Host '=============================================================' -ForegroundColor Cyan
Write-Host "Thư mục dự án : $ProjectRoot"
Write-Host "Thư mục cài   : $InstallRoot"

if (-not (Test-Path (Join-Path $ProjectRoot 'package.json')) -or -not (Test-Path (Join-Path $ProjectRoot 'server\index.js'))) {
    Stop-WithError 'Không tìm thấy mã nguồn dự án. Hãy giữ thư mục cai-dat nằm trong thư mục gốc của dự án.'
}

$laQuanTri = (New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $laQuanTri -and -not $BoQuaQuanTri) {
    Stop-WithError 'Cần chạy với quyền quản trị. Hãy nhấp đúp tệp CAI-DAT.bat thay vì chạy trực tiếp tệp này.'
}

New-Item -ItemType Directory -Force -Path $InstallRoot, $DownloadDir | Out-Null

try {

Write-Step "Bước 1/7: Kiểm tra cổng web $WebPort"
if (Test-PortListening $WebPort) {
    $owner = (Get-NetTCPConnection -LocalPort $WebPort -State Listen | Select-Object -First 1).OwningProcess
    $name = (Get-Process -Id $owner -ErrorAction SilentlyContinue).ProcessName
    Stop-WithError "Cổng $WebPort đang bị chương trình '$name' (PID $owner) chiếm. Hãy tắt chương trình đó (hoặc chạy DUNG.bat nếu hệ thống đang chạy) rồi cài lại."
}
Write-Ok "Cổng $WebPort đang trống"

Write-Step "Bước 2/7: Node.js"
Update-SessionPath
$needNode = $true
if (Get-Command node.exe -ErrorAction SilentlyContinue) {
    $currentVersion = (& node.exe -v).TrimStart('v')
    if ([int]($currentVersion.Split('.')[0]) -ge $MinNodeMajor) {
        $needNode = $false
        Write-Ok "Đã có Node.js v$currentVersion, bỏ qua không cài"
    } else {
        Write-Warn "Node.js v$currentVersion quá cũ (cần từ $MinNodeMajor trở lên), sẽ cài Node.js $NodeMajor"
    }
}
if ($needNode) {
    $baseUrl = "https://nodejs.org/dist/latest-v$NodeMajor.x"
    $sums = (Invoke-WebRequest -Uri "$baseUrl/SHASUMS256.txt" -UseBasicParsing).Content
    $match = [regex]::Match($sums, "([0-9a-f]{64})\s+(node-v$NodeMajor\.\d+\.\d+-x64\.msi)")
    if (-not $match.Success) { Stop-WithError 'Không xác định được bản cài Node.js mới nhất.' }
    $msiPath = Join-Path $DownloadDir $match.Groups[2].Value
    Save-Download @("$baseUrl/$($match.Groups[2].Value)") $msiPath
    if ((Get-FileHash $msiPath -Algorithm SHA256).Hash.ToLower() -ne $match.Groups[1].Value) {
        Remove-Item $msiPath -Force
        Stop-WithError 'Tệp cài Node.js bị hỏng (sai mã SHA256). Hãy chạy lại để tải lại.'
    }
    Write-Host '    Đang cài Node.js (khoảng 1 phút)...'
    $process = Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qn /norestart" -Wait -PassThru
    if ($process.ExitCode -ne 0 -and $process.ExitCode -ne 3010) {
        Stop-WithError "Cài Node.js thất bại (mã $($process.ExitCode))."
    }
    Update-SessionPath
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) {
        Stop-WithError 'Đã cài Node.js nhưng chưa nhận được lệnh node. Hãy khởi động lại máy rồi chạy CAI-DAT.bat lần nữa.'
    }
    Write-Ok "Đã cài Node.js $(& node.exe -v)"
}

Write-Step 'Bước 3/7: Cài thư viện của dự án (mất vài phút)'
Invoke-Npm @('install', '--omit=dev', '--no-audit', '--no-fund')
Write-Ok 'Đã cài thư viện'

Write-Step 'Bước 4/7: PostgreSQL + PostGIS'
$DbPort = $DbPortMoi
$pgBin = $null
$coPostgis = $false
$suDungPostgis = $true
$ourService = Get-Service -Name $PgService -ErrorAction SilentlyContinue
$coSan = if ($ourService) { $null } else { Find-PgCoSan }

if ($ourService) {
    if ($ourService.Status -ne 'Running') { Start-Service $PgService }
    $DbPort = Get-PgPortFromConf $PgDataDir
    $pgBin = Join-Path $PgDir 'bin'
    if (-not (Wait-Port $DbPort 60)) { Stop-WithError "PostgreSQL của hệ thống không mở được cổng $DbPort." }
    Write-Ok "Dịch vụ $PgService đã có từ lần cài trước, cổng $DbPort"
} elseif ((Test-Path (Join-Path $PgDataDir 'PG_VERSION')) -and $BoQuaQuanTri) {
    $pgBin = Join-Path $PgDir 'bin'
    $DbPort = Get-PgPortFromConf $PgDataDir
    if (-not (Test-PortListening $DbPort)) {
        Start-PgThuCong $pgBin
    }
    if (-not (Wait-Port $DbPort 60)) { Stop-WithError "PostgreSQL không mở được cổng $DbPort." }
    Write-Ok "PostgreSQL đã có từ lần cài trước, cổng $DbPort"
} elseif ($coSan) {
    $DbPort = $coSan.Port
    $pgBin = $coSan.Bin
    if ($coSan.Service) {
        if ($coSan.State -ne 'Running') {
            try { Start-Service $coSan.Service } catch { Write-Warn "Không bật được dịch vụ $($coSan.Service): $($_.Exception.Message)" }
        }
        Write-Ok "Máy đã có PostgreSQL (dịch vụ $($coSan.Service), cổng $DbPort). Dùng lại, không cài thêm, không ghi đè."
    } else {
        Write-Ok "Máy đã có PostgreSQL đang chạy ở cổng $DbPort. Dùng lại, không cài thêm, không ghi đè."
    }
    if (-not (Wait-Port $DbPort 60)) { Stop-WithError "PostgreSQL có sẵn trên máy không mở cổng $DbPort. Hãy bật dịch vụ PostgreSQL rồi chạy lại." }
    if ($MatKhauPgCoSan) { $DbPassword = $MatKhauPgCoSan }
} else {
    if (Test-PortListening $DbPort) { Stop-WithError "Cổng $DbPort đang bị chương trình khác chiếm, không cài được PostgreSQL." }
    $zipName = "postgresql-$PgVersion-windows-x64-binaries.zip"
    $zipPath = Join-Path $DownloadDir $zipName
    Save-Download @("https://get.enterprisedb.com/postgresql/$zipName") $zipPath
    if (-not (Test-Path (Join-Path $PgDir 'bin\postgres.exe'))) {
        Write-Host '    Đang giải nén PostgreSQL (khoảng 2-4 phút)...'
        Expand-Zip $zipPath $InstallRoot
    }
    $pgBin = Join-Path $PgDir 'bin'
    if (-not (Test-Path (Join-Path $PgDir 'share\extension\postgis.control'))) {
        $soTep = Install-PostgisVao $PgDir $PgMajorMoi
        Write-Ok "Đã thêm PostGIS vào PostgreSQL ($soTep tệp)"
    }
    if (-not (Test-Path (Join-Path $PgDataDir 'PG_VERSION'))) {
        Write-Host '    Đang khởi tạo dữ liệu PostgreSQL...'
        $pwFile = Join-Path $InstallRoot 'pw.tmp'
        [IO.File]::WriteAllText($pwFile, $DbPassword, $Utf8)
        & (Join-Path $pgBin 'initdb.exe') -D $PgDataDir -U $DbUser -E UTF8 --locale=C -A scram-sha-256 "--pwfile=$pwFile"
        $initCode = $LASTEXITCODE
        Remove-Item $pwFile -Force
        if ($initCode -ne 0) { Stop-WithError 'Khởi tạo PostgreSQL thất bại. Xem chi tiết ở tệp log.' }
        Add-Content -Path (Join-Path $PgDataDir 'postgresql.conf') -Value "`nport = $DbPort`nlisten_addresses = 'localhost'" -Encoding ASCII
    }
    if ($BoQuaQuanTri) {
        Start-PgThuCong $pgBin
    } else {
        & (Join-Path $pgBin 'pg_ctl.exe') register -N $PgService -D $PgDataDir -S auto
        if ($LASTEXITCODE -ne 0) { Stop-WithError "Không đăng ký được dịch vụ $PgService." }
        Start-Service $PgService
    }
    if (-not (Wait-Port $DbPort 60)) { Stop-WithError "PostgreSQL không mở được cổng $DbPort sau 60 giây." }
    Write-Ok "PostgreSQL $PgVersion đang chạy ở cổng $DbPort$(if (-not $BoQuaQuanTri) { " dưới dạng dịch vụ $PgService (tự bật cùng Windows)" })"
}

$check = Invoke-PgQuery $DbPort $DbPassword 'postgres' 'SELECT version() AS v'
while ($check.Code -ne 0) {
    Write-Warn "Không đăng nhập được PostgreSQL bằng tài khoản '$DbUser': $($check.Output)"
    $answer = Read-Host "    Nhập mật khẩu tài khoản $DbUser của PostgreSQL trên máy (Enter để bỏ qua, hệ thống sẽ chạy bằng dữ liệu tệp)"
    if (-not $answer) { break }
    $DbPassword = $answer
    $check = Invoke-PgQuery $DbPort $DbPassword 'postgres' 'SELECT version() AS v'
}

if ($check.Code -ne 0) {
    $suDungPostgis = $false
    Write-Warn 'Bỏ qua PostgreSQL. Hệ thống sẽ đọc dữ liệu trực tiếp từ thư mục data (kết quả hiển thị giống hệt).'
} else {
    Write-Ok "Kết nối PostgreSQL thành công"
    $ext = Invoke-PgQuery $DbPort $DbPassword 'postgres' "SELECT count(*)::int AS n FROM pg_available_extensions WHERE name = 'postgis'"
    $coPostgis = $ext.Output -match '"n":1'
    if (-not $coPostgis) {
        $verRow = Invoke-PgQuery $DbPort $DbPassword 'postgres' "SELECT current_setting('server_version_num')::int / 10000 AS major"
        $major = if ($verRow.Output -match '"major":(\d+)') { [int]$Matches[1] } else { 0 }
        if ($pgBin -and (Test-Path $pgBin) -and $major -gt 0) {
            Write-Warn "PostgreSQL $major trên máy chưa có PostGIS, sẽ bổ sung (chỉ thêm tệp mới, không ghi đè tệp có sẵn)"
            try {
                $soTep = Install-PostgisVao (Split-Path -Parent $pgBin) $major
                Write-Ok "Đã thêm $soTep tệp PostGIS"
                $ext = Invoke-PgQuery $DbPort $DbPassword 'postgres' "SELECT count(*)::int AS n FROM pg_available_extensions WHERE name = 'postgis'"
                $coPostgis = $ext.Output -match '"n":1'
            } catch {
                Write-Warn "Không bổ sung được PostGIS: $($_.Exception.Message)"
            }
        }
    }
    if (-not $coPostgis) {
        $suDungPostgis = $false
        Write-Warn 'PostgreSQL trên máy không có PostGIS. Hệ thống sẽ đọc dữ liệu trực tiếp từ thư mục data (kết quả hiển thị giống hệt).'
    } else {
        Write-Ok 'PostGIS sẵn sàng'
    }
}

Write-Step 'Bước 5/7: Tạo tệp cấu hình .env'
$envPath = Join-Path $ProjectRoot '.env'
if (Test-Path $envPath) {
    Copy-Item $envPath "$envPath.bak" -Force
    Write-Warn 'Đã có tệp .env cũ, đã sao lưu thành .env.bak'
}
$secretBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($secretBytes)
$jwtSecret = -join ($secretBytes | ForEach-Object { $_.ToString('x2') })
$dataMode = if ($suDungPostgis) { '' } else { 'file' }
$databaseUrl = "postgres://${DbUser}:$([uri]::EscapeDataString($DbPassword))@localhost:$DbPort/$DbName"
$envContent = "PORT=$WebPort`r`nDATA_MODE=$dataMode`r`nDATABASE_URL=$databaseUrl`r`nJWT_SECRET=$jwtSecret`r`n"
[IO.File]::WriteAllText($envPath, $envContent, $Utf8)
Write-Ok "Đã tạo .env (cổng $WebPort, chế độ dữ liệu: $(if ($suDungPostgis) { 'PostGIS' } else { 'tệp' }))"

Write-Step "Bước 6/7: Tạo cơ sở dữ liệu $DbName và nạp dữ liệu"
if (-not $suDungPostgis) {
    Write-Ok 'Bỏ qua vì đang dùng chế độ dữ liệu tệp'
} else {
    $dbExists = Invoke-PgQuery $DbPort $DbPassword 'postgres' "SELECT count(*)::int AS n FROM pg_database WHERE datname = '$DbName'"
    if ($dbExists.Output -notmatch '"n":1') {
        $created = Invoke-PgQuery $DbPort $DbPassword 'postgres' "CREATE DATABASE $DbName ENCODING 'UTF8' TEMPLATE template0"
        if ($created.Code -ne 0) { Stop-WithError "Không tạo được cơ sở dữ liệu ${DbName}: $($created.Output)" }
        Write-Ok "Đã tạo cơ sở dữ liệu $DbName"
    } else {
        Write-Ok "Cơ sở dữ liệu $DbName đã có, không tạo lại"
    }
    $danhSach = ($BangDuAn | ForEach-Object { "'$_'" }) -join ','
    $tables = Invoke-PgQuery $DbPort $DbPassword $DbName "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ($danhSach)"
    $tableCount = if ($tables.Output -match '"n":(\d+)') { [int]$Matches[1] } else { 0 }
    $runSeed = $true
    if ($tableCount -gt 0) {
        Write-Warn "Cơ sở dữ liệu '$DbName' đã có $tableCount bảng của hệ thống."
        $answer = Read-Host '    Gõ XOA để XÓA toàn bộ dữ liệu và nạp lại, nhấn Enter để GIỮ NGUYÊN dữ liệu'
        if ($answer -ne 'XOA') {
            $runSeed = $false
            Write-Ok 'Giữ nguyên dữ liệu hiện có'
        }
    }
    if ($runSeed) {
        Invoke-Npm @('run', 'seed')
        Write-Ok 'Đã nạp dữ liệu: 22 quận/huyện, 6 thông số, 9.504 bản ghi thống kê, 416 ô lưới'
    }
}

Write-Step 'Bước 7/7: pgAdmin 4 (xem dữ liệu) và lối tắt'
$pgAdminExe = $null
if ($suDungPostgis) {
    $pgRoots = @()
    if ($pgBin) { $pgRoots += (Split-Path -Parent $pgBin) }
    $pgAdminExe = Find-PgAdmin $pgRoots
    if ($pgAdminExe) {
        Write-Ok "Đã có pgAdmin 4: $pgAdminExe, bỏ qua không cài"
    } elseif (-not $laQuanTri) {
        Write-Warn 'Không có quyền quản trị nên bỏ qua cài pgAdmin 4'
    } else {
        try {
            Install-PgAdmin
            $pgAdminExe = Find-PgAdmin $pgRoots
            if ($pgAdminExe) { Write-Ok 'Đã cài pgAdmin 4' }
        } catch {
            Write-Warn "Cài pgAdmin 4 thất bại: $($_.Exception.Message). Hệ thống vẫn chạy bình thường."
        }
    }
    if ($pgAdminExe) { Add-PgAdminServer $pgAdminExe $DbPort }

    $ourBin = Join-Path $PgDir 'bin'
    if ($laQuanTri -and ($pgBin -eq $ourBin) -and (Test-Path (Join-Path $ourBin 'psql.exe'))) {
        $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
        if (($machinePath -split ';') -notcontains $ourBin) {
            [Environment]::SetEnvironmentVariable('Path', "$machinePath;$ourBin", 'Machine')
            Write-Ok 'Đã thêm lệnh psql, pg_dump vào PATH (mở cửa sổ lệnh mới để dùng)'
        }
    }
}

if (-not $KhongTaoLoiTat) {
    $desktop = if ($laQuanTri) { [Environment]::GetFolderPath('CommonDesktopDirectory') } else { [Environment]::GetFolderPath('Desktop') }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut((Join-Path $desktop "$TenHienThi.lnk"))
    $shortcut.TargetPath = Join-Path $ScriptDir 'CHAY.bat'
    $shortcut.WorkingDirectory = $ScriptDir
    $shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,13"
    $shortcut.Save()
    $stopShortcut = $shell.CreateShortcut((Join-Path $desktop "Tắt $TenHienThi.lnk"))
    $stopShortcut.TargetPath = Join-Path $ScriptDir 'DUNG.bat'
    $stopShortcut.WorkingDirectory = $ScriptDir
    $stopShortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,27"
    $stopShortcut.Save()
    if ($pgAdminExe) {
        $dataShortcut = $shell.CreateShortcut((Join-Path $desktop "Xem dữ liệu $TenHienThi.lnk"))
        $dataShortcut.TargetPath = $pgAdminExe
        $dataShortcut.WorkingDirectory = Split-Path -Parent $pgAdminExe
        $dataShortcut.Save()
    }
    Write-Ok 'Đã tạo lối tắt trên màn hình'
}

} catch {
    Stop-WithError $_.Exception.Message
}

Write-Host ''
Write-Host '=============================================================' -ForegroundColor Green
Write-Host '  CÀI ĐẶT HOÀN TẤT' -ForegroundColor Green
Write-Host '=============================================================' -ForegroundColor Green
Write-Host "  Địa chỉ    : http://localhost:$WebPort"
Write-Host "  Quản trị   : $LoginHint"
if ($suDungPostgis) {
    Write-Host "  Cơ sở dữ liệu: $DbName tại localhost:$DbPort, tài khoản $DbUser"
} else {
    Write-Host '  Dữ liệu    : đọc từ thư mục data (chưa dùng PostgreSQL)'
}
Write-Host ''

Stop-Transcript | Out-Null

if (-not $KhongMoTrinhDuyet) {
    Start-Process (Join-Path $ScriptDir 'CHAY.bat') -WorkingDirectory $ScriptDir
}
