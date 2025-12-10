cd /d %~dp0

:: Node を別ウィンドウで起動（ここがポイント）
start "" cmd /c node server.js

:: 1秒待ってからブラウザを開く
timeout /t 1 >nul

:: Chrome を開く
start "" "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" http://localhost:3000

pause
