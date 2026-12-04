@echo off
chcp 65001 >nul
title Nạp lại dữ liệu Chất lượng không khí TP.HCM
echo ============================================================
echo  CẢNH BÁO: Lệnh này XÓA TOÀN BỘ dữ liệu hiện có trong
echo  cơ sở dữ liệu khong_khi_hcm_demo và nạp lại dữ liệu ban đầu.
echo ============================================================
set /p XACNHAN=Gõ XOA rồi nhấn Enter để tiếp tục (gõ khác để hủy): 
if /i not "%XACNHAN%"=="XOA" (
    echo Đã hủy, dữ liệu được giữ nguyên.
    pause
    exit /b
)
cd /d "%~dp0.."
call npm.cmd run seed
echo.
pause
