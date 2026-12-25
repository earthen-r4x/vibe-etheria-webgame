@echo off
setlocal EnableDelayedExpansion

REM ============================================================
REM  Dump toan bo source code du an ra project-dump.txt
REM  Cach chay: double-click file nay
REM            hoac: scripts\dump-project.bat
REM ============================================================

REM --- Xac dinh project root (chua package.json) ---
set "ROOT=%~dp0"
if not exist "%ROOT%package.json" (
    for %%I in ("%~dp0..") do (
        if exist "%%~fI\package.json" set "ROOT=%%~fI\"
    )
)

set "OUT=%ROOT%project-dump.txt"
set /a COUNT=0

echo Scanning: %ROOT%
echo Output:   %OUT%
echo.

REM --- Header ---
>  "%OUT%" echo # PROJECT DUMP
>> "%OUT%" echo # Root: %ROOT%
>> "%OUT%" echo # Generated: %DATE% %TIME%
>> "%OUT%" echo.

REM --- Cac thu muc can quet (bo qua node_modules, dist, cache...) ---
for %%D in (src docs scripts tests public templates supabase audio .agents .cursor .github .vscode) do (
    if exist "%ROOT%%%D" (
        call :walk "%ROOT%%%D"
    )
)

REM --- Cac file o thu muc goc ---
for /f "delims=" %%F in ('dir /b /a-d "%ROOT%" 2^>nul') do (
    call :handle "%ROOT%%%F"
)

echo.
echo Done. Total files written: %COUNT%
echo Output: %OUT%
echo.
pause
exit /b


REM ============================================================
REM  :walk - Duyet de quy 1 thu muc
REM ============================================================
:walk
set "DIR=%~1"

REM File trong thu muc
for /f "delims=" %%F in ('dir /b /a-d "%DIR%" 2^>nul') do (
    call :handle "%DIR%\%%F"
)

REM Thu muc con (bo qua cac thu muc build/dependency)
for /f "delims=" %%S in ('dir /b /ad "%DIR%" 2^>nul') do (
    set "SKIPDIR=0"
    for %%X in (node_modules dist build .git coverage .vite-temp .vitest-cache test-results .next .cache .turbo .vercel .idea .vs) do (
        if /i "%%S"=="%%X" set "SKIPDIR=1"
    )
    if "!SKIPDIR!"=="0" call :walk "%DIR%\%%S"
)
exit /b


REM ============================================================
REM  :handle - Loc file + ghi vao output
REM ============================================================
:handle
set "FULL=%~1"
set "NAME=%~nx1"
set "EXT=%~x1"

REM Bo qua file theo ten
for %%N in (package-lock.json pnpm-lock.yaml yarn.lock project-dump.txt .DS_Store Thumbs.db) do (
    if /i "!NAME!"=="%%N" exit /b
)

REM Bo qua file binary theo duoi
for %%E in (.png .jpg .jpeg .gif .webp .ico .svgz .mp3 .wav .ogg .flac .m4a .aac .mp4 .webm .mov .avi .woff .woff2 .ttf .otf .eot .zip .tar .gz .rar .7z .pdf .doc .docx .xls .xlsx .exe .dll .so .dylib .bin .dat .node .wasm .map .lock) do (
    if /i "!EXT!"=="%%E" exit /b
)

REM Bo qua file lon hon 2MB
if %~z1 GTR 2097152 exit /b

REM Duong dan tuong doi
set "REL=!FULL:%ROOT%=!"
set "REL=!REL:\=/!"

set /a COUNT+=1

>> "%OUT%" echo.
>> "%OUT%" echo ================================================================================
>> "%OUT%" echo FILE: !REL!
>> "%OUT%" echo ================================================================================
>> "%OUT%" echo.

type "!FULL!" >> "%OUT%" 2>nul
echo. >> "%OUT%"
exit /b