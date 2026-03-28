CC=gcc
CFLAGS=-O3 -shared -fPIC
LDFLAGS=-lm

all: orbit_engine.so

orbit_engine.so: orbit_engine.c
	$(CC) $(CFLAGS) -o orbit_engine.so orbit_engine.c $(LDFLAGS)

clean:
	rm -f orbit_engine.so
