@echo off
title VYORA CMS Admin
cd /d "C:\Users\Admin\Downloads\VYORA-E-Commerce-website-main"
start "" cmd /c "timeout /t 5 /nobreak >nul & start http://localhost:3000/admin"
npm run dev
pause
