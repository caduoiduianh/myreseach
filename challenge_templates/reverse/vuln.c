#include <stdio.h>
#include <string.h>
#include <stdlib.h>

void ignore_me() {
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stdin, NULL, _IONBF, 0);
}

int main() {
    ignore_me();
    char password[32];
    int is_admin = 0;

    printf("Welcome!\n"); // Banner match with Bot check // And don't delete it will failed bot check
    printf("Your password: ");
    gets(password); // Buffer Overflow

    if (strcmp(password, "SuperSecret") == 0) {
        is_admin = 1;
    }

    if (is_admin) {
        printf("Access Granted! Flag:\n");
        system("cat /work/reverse/flag.txt");
    } else {
        printf("Access Denied.\n");
    }
    return 0;
}
