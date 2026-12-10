
# DSA Final Project — Student Starter Application

This project contains two C programs with a local browser UI:
1. Moisture Rule Compiler using a Binary Expression Tree (AST).
2. Infix / Postfix / Prefix converter using an array-based stack.

Python Flask is only the local UI bridge. The expression parsing, AST, stack conversion,
and postfix evaluation are implemented in C.

## Windows 11 + VS Code setup

### 1. Install required software
- Install Visual Studio Code.
- Install Python 3.10 or newer.
- Install GCC using a MinGW-w64 distribution (for example, MSYS2).
- Add the GCC `bin` directory to Windows PATH.
- Open a NEW VS Code terminal and run `gcc --version` and `python --version`.

### 2. Open this folder
In VS Code choose File → Open Folder → select `DSA_Final_Project`.

### 3. Create a virtual environment and install Flask
In the VS Code PowerShell terminal:
```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```
If PowerShell blocks activation, run this once in that terminal:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```
Alternatively, skip activation and install with:
```powershell
py -m pip install -r requirements.txt
```

### 4. Compile the C programs
In PowerShell:
```powershell
.\build.bat
```
You should see: `Build successful. Both C programs are ready.`

### 5. Start the UI
```powershell
python app.py
```
Open this address in Chrome or Edge:
http://127.0.0.1:5000

Keep the terminal open while using the app. Press Ctrl+C in the terminal to stop it.

## Test the C programs directly
After building, run:
```powershell
.\bin\moisture_ast.exe "(moisture < 35 || dry_soil == 1) && !soil_wet" 32 0 0
.\bin\expression_stack.exe "(8 + 4) * 2 - 6"
```
The first result should be TRUE (1), with 10 AST nodes and height 4.
The second expression should convert to postfix `8 4 + 2 * 6 -` and evaluate to 18.

For the assignment's separate postfix example:
`8 4 2 * + 6 -` evaluates to 10. The UI currently converts infix input and evaluates it if all operands are numeric.

## Notes / limitations to review before submission
- The AST parser supports the assignment's operators: `&&`, `||`, `!`, `<`, `>`, and `==`, plus parentheses, integer values, and the three named soil variables.
- The stack converter supports `+`, `-`, `*`, `/`, `%`, parentheses, numeric values and identifiers. Evaluation is only possible when every operand is numeric.
- The AST's tree graphic in the browser is a conceptual illustration. Traversal strings, node count, height and evaluation come from the C AST engine.
- The stack trace shown in the UI is a conversion summary, not a full per-token stack snapshot. The assignment asks for the stack contents at each major step, so add a detailed trace before final submission.
- Unary minus is tokenized as `u-` for prefix/postfix conversion. Check and test this behavior with your lecturer's expected conventions.
- Review and understand every function. Do not submit code you cannot explain. Test malformed input, unknown variable names, stack underflow/overflow, and division by zero.
