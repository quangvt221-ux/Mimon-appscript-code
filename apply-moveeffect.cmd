@echo off
rem MOVEEFFECT-01: dua code burn, poison, para, slow vao thu muc nay. KHONG push.
cd /d "%~dp0"
set "P=%~dp0moveeffect-01-full.patch"
if not exist "%P%" set "P=%USERPROFILE%\Downloads\moveeffect-01-full.patch"
if not exist "%P%" (
  echo Khong thay file moveeffect-01-full.patch. Hay tai tu khung chat vao Downloads roi chay lai.
  goto end
)
git checkout main || goto fail
git pull --ff-only || goto fail
git am --3way --keep-cr "%P%" || goto amfail
echo.
echo XONG. Code da nam trong thu muc, chua push. Khi muon day len: git push origin main
goto end
:amfail
git am --abort
:fail
echo.
echo CO LOI. Chup man hinh cac dong phia tren gui lai.
:end
pause
