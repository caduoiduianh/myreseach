#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

void print_flag() {
    char flag[100];
    FILE *f = fopen("flag.txt", "r"); 
    if (f) {
        fgets(flag, sizeof(flag), f);
        printf("Flag: %s\n", flag);
        fclose(f);
    }
    else {
        printf("Failed to open flag. Make sure flag.txt exists.\n");
    }
}

void vuln() {
    char buffer[64];
    printf("Enter password to verify: ");
    fflush(stdout);
    gets(buffer); 
}

int main() {
    setbuf(stdout, NULL);
    setbuf(stdin, NULL);
    setbuf(stderr, NULL);

    printf("Welcome to super secure system\n");
    vuln();
    return 0;
}