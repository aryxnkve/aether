#include <math.h>
#include <stdlib.h>

#define MU 398600.4418
#define RE 6378.137
#define J2 1.08263e-3
#define MAX_CAP 16
#define MAX_DEPTH 12
#define THRESHOLD 0.100

typedef struct {
    double x, y, z;
    double vx, vy, vz;
} State;

typedef struct {
    double cx, cy, cz;
    double hw;
    int children[8];
    int *objs;
    int obj_cap;
    int obj_count;
    int is_leaf;
} Node;

Node *tree = NULL;
int tree_size = 0;
int tree_cap = 0;

int new_node(double cx, double cy, double cz, double hw) {
    if (tree_size >= tree_cap) {
        tree_cap = tree_cap == 0 ? 10000 : tree_cap * 2;
        tree = (Node *)realloc(tree, tree_cap * sizeof(Node));
    }
    int id = tree_size++;
    tree[id].cx = cx;
    tree[id].cy = cy;
    tree[id].cz = cz;
    tree[id].hw = hw;
    tree[id].is_leaf = 1;
    tree[id].obj_count = 0;
    tree[id].obj_cap = 4;
    tree[id].objs = (int *)malloc(4 * sizeof(int));
    for (int i=0; i<8; i++) tree[id].children[i] = -1;
    return id;
}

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

void rk4(State *s, double dt) {
    double ax1, ay1, az1, ax2, ay2, az2, ax3, ay3, az3, ax4, ay4, az4;
    get_accel(s->x, s->y, s->z, &ax1, &ay1, &az1);
    get_accel(s->x + 0.5*dt*s->vx, s->y + 0.5*dt*s->vy, s->z + 0.5*dt*s->vz, &ax2, &ay2, &az2);
    get_accel(s->x + 0.5*dt*(s->vx + 0.5*dt*ax1), s->y + 0.5*dt*(s->vy + 0.5*dt*ay1), s->z + 0.5*dt*(s->vz + 0.5*dt*az1), &ax3, &ay3, &az3);
    get_accel(s->x + dt*(s->vx + 0.5*dt*ax2), s->y + dt*(s->vy + 0.5*dt*ay2), s->z + dt*(s->vz + 0.5*dt*az2), &ax4, &ay4, &az4);
    s->x += (dt/6.0) * (s->vx + 2.0*(s->vx + 0.5*dt*ax1) + 2.0*(s->vx + 0.5*dt*ax2) + (s->vx + dt*ax3));
    s->y += (dt/6.0) * (s->vy + 2.0*(s->vy + 0.5*dt*ay1) + 2.0*(s->vy + 0.5*dt*ay2) + (s->vy + dt*ay3));
    s->z += (dt/6.0) * (s->vz + 2.0*(s->vz + 0.5*dt*az1) + 2.0*(s->vz + 0.5*dt*az2) + (s->vz + dt*az3));
    s->vx += (dt/6.0) * (ax1 + 2.0*ax2 + 2.0*ax3 + ax4);
    s->vy += (dt/6.0) * (ay1 + 2.0*ay2 + 2.0*ay3 + ay4);
    s->vz += (dt/6.0) * (az1 + 2.0*az2 + 2.0*az3 + az4);
}

int get_octant(Node *n, double x, double y, double z) {
    int oct = 0;
    if (x >= n->cx) oct |= 4;
    if (y >= n->cy) oct |= 2;
    if (z >= n->cz) oct |= 1;
    return oct;
}

void subdivide(int node_idx) {
    Node *n = &tree[node_idx];
    double qw = n->hw * 0.5;
    n->children[0] = new_node(n->cx - qw, n->cy - qw, n->cz - qw, qw);
    n->children[1] = new_node(n->cx - qw, n->cy - qw, n->cz + qw, qw);
    n->children[2] = new_node(n->cx - qw, n->cy + qw, n->cz - qw, qw);
    n->children[3] = new_node(n->cx - qw, n->cy + qw, n->cz + qw, qw);
    n->children[4] = new_node(n->cx + qw, n->cy - qw, n->cz - qw, qw);
    n->children[5] = new_node(n->cx + qw, n->cy - qw, n->cz + qw, qw);
    n->children[6] = new_node(n->cx + qw, n->cy + qw, n->cz - qw, qw);
    n->children[7] = new_node(n->cx + qw, n->cy + qw, n->cz + qw, qw);
    tree[node_idx].is_leaf = 0;
}

void insert(int node_idx, int obj_idx, State *states, int depth) {
    Node *n = &tree[node_idx];
    if (n->is_leaf) {
        if (n->obj_count < MAX_CAP || depth >= MAX_DEPTH) {
            if (n->obj_count >= n->obj_cap) {
                n->obj_cap *= 2;
                n->objs = (int *)realloc(n->objs, n->obj_cap * sizeof(int));
            }
            n->objs[n->obj_count++] = obj_idx;
        } else {
            subdivide(node_idx);
            for (int i=0; i<tree[node_idx].obj_count; i++) {
                int old_i = tree[node_idx].objs[i];
                int oct = get_octant(&tree[node_idx], states[old_i].x, states[old_i].y, states[old_i].z);
                insert(tree[node_idx].children[oct], old_i, states, depth + 1);
            }
            tree[node_idx].obj_count = 0;
            int oct = get_octant(&tree[node_idx], states[obj_idx].x, states[obj_idx].y, states[obj_idx].z);
            insert(tree[node_idx].children[oct], obj_idx, states, depth + 1);
        }
    } else {
        int oct = get_octant(n, states[obj_idx].x, states[obj_idx].y, states[obj_idx].z);
        insert(n->children[oct], obj_idx, states, depth + 1);
    }
}

int intersect(Node *n, double minx, double maxx, double miny, double maxy, double minz, double maxz) {
    if (minx > n->cx + n->hw || maxx < n->cx - n->hw) return 0;
    if (miny > n->cy + n->hw || maxy < n->cy - n->hw) return 0;
    if (minz > n->cz + n->hw || maxz < n->cz - n->hw) return 0;
    return 1;
}

void query(int node_idx, double px, double py, double pz, double r, State *states, int self_idx, int *out, int *found, int max_out, int *seen) {
    Node *n = &tree[node_idx];
    if (!intersect(n, px-r, px+r, py-r, py+r, pz-r, pz+r)) return;
    if (n->is_leaf) {
        for (int i=0; i<n->obj_count; i++) {
            int target = n->objs[i];
            if (target <= self_idx) continue;
            double dx = px - states[target].x;
            double dy = py - states[target].y;
            double dz = pz - states[target].z;
            if (dx*dx + dy*dy + dz*dz <= r*r) {
                if (!seen[target]) {
                    if (*found < max_out - 1) {
                        out[*found] = self_idx;
                        out[*found + 1] = target;
                        *found += 2;
                    }
                    seen[target] = 1;
                }
            }
        }
    } else {
        for (int i=0; i<8; i++) {
            if (n->children[i] != -1) {
                query(n->children[i], px, py, pz, r, states, self_idx, out, found, max_out, seen);
            }
        }
    }
}

void free_tree() {
    for (int i=0; i<tree_size; i++) {
        if (tree[i].objs) {
            free(tree[i].objs);
        }
    }
    if (tree) {
        free(tree);
        tree = NULL;
    }
    tree_size = 0;
    tree_cap = 0;
}

void advance_and_detect(State *states, int num_objects, double dt, int *out_collisions, int *out_count) {
    for (int i=0; i<num_objects; i++) {
        rk4(&states[i], dt);
    }
    free_tree();
    int root = new_node(0.0, 0.0, 0.0, 100000.0);
    for (int i=0; i<num_objects; i++) {
        insert(root, i, states, 0);
    }
    int max_out = *out_count;
    *out_count = 0;
    int *seen = (int*)calloc(num_objects, sizeof(int));
    for (int i=0; i<num_objects; i++) {
        for (int j=0; j<num_objects; j++) seen[j] = 0;
        query(root, states[i].x, states[i].y, states[i].z, THRESHOLD, states, i, out_collisions, out_count, max_out, seen);
    }
    free(seen);
}
