@echo off
rem Puntual: enciende el servidor y abre las laminas a pantalla completa.
rem Doble clic y listo. Para cerrar: Alt+F4 y luego la ventana "Puntual servidor".
setlocal EnableDelayedExpansion
cd /d "%~dp0.."
where node >nul 2>nul || (echo Falta Node.js 22.18 o superior. & pause & exit /b 1)
if not exist web\dist\index.html call npm run construir
start "Puntual servidor" /min cmd /k npm start
timeout /t 2 /nobreak >nul
set "PAGINA=%CD:\=/%/presentacion/index.html"
set "PAGINA=file:///!PAGINA: =%%20!"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%CHROME%" (start "" "%CHROME%" --start-fullscreen --app="%PAGINA%" & exit /b)
if exist "%EDGE%" (start "" "%EDGE%" --start-fullscreen --app="%PAGINA%" & exit /b)
start "" "presentacion\index.html"
