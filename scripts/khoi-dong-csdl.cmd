@echo off
chcp 65001 >nul
set PG_HOME=%USERPROFILE%\pgsql-khongkhi
if not exist "%PG_HOME%\pgsql\bin\pg_ctl.exe" (
  echo Không tìm thấy PostgreSQL tại %PG_HOME%. Xem README.md mục Cài PostgreSQL + PostGIS.
  exit /b 1
)
"%PG_HOME%\pgsql\bin\pg_ctl.exe" -D "%PG_HOME%\data" -l "%PG_HOME%\postgres.log" status >nul 2>&1
if %errorlevel%==0 (
  echo PostgreSQL đang chạy.
  exit /b 0
)
start "" /b "%PG_HOME%\pgsql\bin\pg_ctl.exe" -D "%PG_HOME%\data" -l "%PG_HOME%\postgres.log" -o "-p 5432" start
echo Đã khởi động PostgreSQL ở cổng 5432.
