@echo off
chcp 65001 >nul
title Tắt Chất lượng không khí TP.HCM
echo Đang tắt máy chủ (cổng 3000)...
powershell -NoProfile -Command "$ids = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue; Write-Host ('  Da dung tien trinh PID ' + $id) }; if (-not $ids) { Write-Host '  He thong khong chay.' }"
echo Xong. PostgreSQL vẫn chạy nền để giữ dữ liệu, không cần tắt.
timeout /t 5 >nul
