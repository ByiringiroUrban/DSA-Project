#!/bin/bash
mkdir -p bin
gcc -std=c11 -Wall -Wextra -O2 c_src/moisture_ast.c -o bin/moisture_ast
gcc -std=c11 -Wall -Wextra -O2 c_src/expression_stack.c -o bin/expression_stack
echo "Build complete."
