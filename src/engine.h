#include <sqlite3.h>
void chart_ephemeris(const char *path);
int chart_positions(double julian_day, double latitude, double longitude, double *positions);
int chart_convert_julian(int y,int m,int d,int *out_y,int *out_m,int *out_d);
