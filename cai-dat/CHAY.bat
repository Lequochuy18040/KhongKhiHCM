@echo off
chcp 65001 >nul
title Khởi động Chất lượng không khí TP.HCM
set "ROOT=%~dp0.."

if not exist "%ROOT%\.env" (
    echo [LỖI] Chưa cài đặt. Hãy chạy CAI-DAT.bat trước.
    pause
    exit /b 1
)

sc query KhongKhiHCMPostgreSQL >nul 2>&1
if %errorlevel% equ 0 (
    sc query KhongKhiHCMPostgreSQL | find "RUNNING" >nul || net start KhongKhiHCMPostgreSQL
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if %errorlevel% equ 0 (
    echo Hệ thống đã chạy sẵn, mở trình duyệt...
    start "" http://localhost:3000
    timeout /t 3 >nul
    exit /b 0
)

echo Bật máy chủ (cổng 3000)...
start "Chat luong khong khi TP.HCM - May chu (GIU MO)" /D "%ROOT%" cmd /k node server\index.js

echo Đang chờ hệ thống sẵn sàng...
powershell -NoProfile -Command "for ($i = 0; $i -lt 60; $i++) { if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 }; Start-Sleep -Seconds 1 }; exit 1"
if %errorlevel% neq 0 (
    echo [LỖI] Hệ thống chưa khởi động sau 60 giây. Xem thông báo trong cửa sổ đen vừa mở.
    pause
    exit /b 1
)

start "" http://localhost:3000
echo.
echo Hệ thống đang chạy tại http://localhost:3000
echo Giữ nguyên cửa sổ đen vừa mở, không đóng. Muốn tắt hệ thống thì chạy DUNG.bat.
timeout /t 8 >nul
