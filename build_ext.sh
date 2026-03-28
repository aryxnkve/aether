#!/bin/bash
gcc -O3 -shared -fPIC -o fast_math.so fast_math.c -lm
