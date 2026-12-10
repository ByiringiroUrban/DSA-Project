@echo off
setlocal
if not exist bin mkdir bin
where gcc >nul 2>nul
if errorlevel 1 (
 echo ERROR: GCC was not found. Install MinGW-w64 and add its bin folder to PATH.
 pause
 exit /b 1
)
echo Building Task 1...
gcc -std=c11 -Wall -Wextra -O2 c_src\moisture_ast.c -o bin\moisture_ast.exe
if errorlevel 1 goto failed
echo Building Task 2...
gcc -std=c11 -Wall -Wextra -O2 c_src\expression_stack.c -o bin\expression_stack.exe
if errorlevel 1 goto failed
echo.
echo Build successful. Both C programs are ready.
pause
exit /b 0
:failed
echo.
echo Build failed. Read the compiler errors above.
pause
exit /b 1
