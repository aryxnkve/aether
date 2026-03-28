#include <math.h>
#include <stdlib.h>
#include <string.h>

#define MU 398600.4418
#define J2 1.08263e-3
#define RE 6378.137
#define TABLE_SIZE 1000003
#define CELL_SIZE 0.5

typedef struct {
    double x, y, z;
    double vx, vy, vz;
} State;

typedef struct {
    int sat_idx;
    int deb_idx;
} CollisionPair;

void get_accel(double x, double y, double z, double *ax, double *ay, double *az) {
    double r2 = x*x + y*y + z*z;
    double r = sqrt(r2);
    double r3 = r2 * r;
    double r5 = r3 * r2;
    double f1 = -MU / r3;
    
    double term = 1.5 * J2 * MU * RE * RE / r5;
    double z2_r2 = 5.0 * (z*z) / r2;
    
    *ax = f1 * x + term * x * (z2_r2 - 1.0);
    *ay = f1 * y + term * y * (z2_r2 - 1.0);
    *az = f1 * z + term * z * (z2_r2 - 3.0);
}

void rk4_step(State *s, double dt) {
    double ax1, ay1, az1;
    double ax2, ay2, az2;
    double ax3, ay3, az3;
    double ax4, ay4, az4;

    get_accel(s->x, s->y, s->z, &ax1, &ay1, &az1);
    
    double x2 = s->x + 0.5 * dt * s->vx;
    double y2 = s->y + 0.5 * dt * s->vy;
    double z2 = s->z + 0.5 * dt * s->vz;
    get_accel(x2, y2, z2, &ax2, &ay2, &az2);
    
    double x3 = s->x + 0.5 * dt * (s->vx + 0.5 * dt * ax1);
    double y3 = s->y + 0.5 * dt * (s->vy + 0.5 * dt * ay1);
    double z3 = s->z + 0.5 * dt * (s->vz + 0.5 * dt * az1);
    get_accel(x3, y3, z3, &ax3, &ay3, &az3);
    
    double x4 = s->x + dt * (s->vx + 0.5 * dt * ax2);
    double y4 = s->y + dt * (s->vy + 0.5 * dt * ay2);
    double z4 = s->z + dt * (s->vz + 0.5 * dt * az2);
    get_accel(x4, y4, z4, &ax4, &ay4, &az4);

    s->x += dt / 6.0 * (s->vx + 2.0 * (s->vx + 0.5 * dt * ax1) + 2.0 * (s->vx + 0.5 * dt * ax2) + (s->vx + dt * ax3));
    s->y += dt / 6.0 * (s->vy + 2.0 * (s->vy + 0.5 * dt * ay1) + 2.0 * (s->vy + 0.5 * dt * ay2) + (s->vy + dt * ay3));
    s->z += dt / 6.0 * (s->vz + 2.0 * (s->vz + 0.5 * dt * az1) + 2.0 * (s->vz + 0.5 * dt * az2) + (s->vz + dt * az3));
    
    s->vx += dt / 6.0 * (ax1 + 2.0 * ax2 + 2.0 * ax3 + ax4);
    s->vy += dt / 6.0 * (ay1 + 2.0 * ay2 + 2.0 * ay3 + ay4);
    s->vz += dt / 6.0 * (az1 + 2.0 * az2 + 2.0 * az3 + az4);
}

void step_objects(State *objects, int count, double dt) {
    for (int i = 0; i < count; i++) {
        rk4_step(&objects[i], dt);
    }
}

unsigned int hash_cell(int cx, int cy, int cz) {
    unsigned int h = (unsigned int)(cx * 73856093 ^ cy * 19349663 ^ cz * 83492791);
    return h % TABLE_SIZE;
}

int find_collisions(State *sats, int num_sats, State *debris, int num_debris, CollisionPair *out_pairs, int max_pairs) {
    int *head = (int *)malloc(TABLE_SIZE * sizeof(int));
    int *next = (int *)malloc(num_debris * sizeof(int));
    
    for (int i = 0; i < TABLE_SIZE; i++) head[i] = -1;
    for (int i = 0; i < num_debris; i++) next[i] = -1;

    for (int i = 0; i < num_debris; i++) {
        int cx = (int)floor(debris[i].x / CELL_SIZE);
        int cy = (int)floor(debris[i].y / CELL_SIZE);
        int cz = (int)floor(debris[i].z / CELL_SIZE);
        unsigned int h = hash_cell(cx, cy, cz);
        next[i] = head[h];
        head[h] = i;
    }

    int found = 0;
    
    for (int i = 0; i < num_sats; i++) {
        int cx = (int)floor(sats[i].x / CELL_SIZE);
        int cy = (int)floor(sats[i].y / CELL_SIZE);
        int cz = (int)floor(sats[i].z / CELL_SIZE);

        for (int dx = -1; dx <= 1; dx++) {
            for (int dy = -1; dy <= 1; dy++) {
                for (int dz = -1; dz <= 1; dz++) {
                    unsigned int h = hash_cell(cx + dx, cy + dy, cz + dz);
                    int d_idx = head[h];
                    while (d_idx != -1) {
                        double dx_val = sats[i].x - debris[d_idx].x;
                        double dy_val = sats[i].y - debris[d_idx].y;
                        double dz_val = sats[i].z - debris[d_idx].z;
                        double dist2 = dx_val*dx_val + dy_val*dy_val + dz_val*dz_val;
                        
                        if (dist2 < 0.01) {
                            if (found < max_pairs) {
                                out_pairs[found].sat_idx = i;
                                out_pairs[found].deb_idx = d_idx;
                                found++;
                            }
                        }
                        d_idx = next[d_idx];
                    }
                }
            }
        }
    }

    free(head);
    free(next);
    
    return found;
}
