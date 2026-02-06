cd /d %~dp0

:: Node を別ウィンドウで起動
start "" cmd /c node server.js

:: XAMPP コントロールパネルを起動
start "" "C:\xampp\xampp-control.exe"

:: 1秒待つ
timeout /t 1 >nul

:: Chrome を開く
start "" "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" http://localhost:3000/login.html

pause

