FROM php:7.4-apache

# Copy code from web folder
COPY src/ /var/www/html/

# Create flag file example, chmod for bot overwrite
COPY flag.txt /var/www/html/flag.txt
RUN chmod 777 /var/www/html/flag.txt
RUN chown www-data:www-data /var/www/html/flag.txt

# Open port 80
EXPOSE 80
