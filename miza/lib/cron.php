<?php
declare(strict_types=1);
/*
 * Periodična opravila (cPanel -> Cron Jobs, vsakih 5 minut):
 *   php -q /home/UPORABNIK/public_html/miza/lib/cron.php >/dev/null 2>&1
 *
 * - vrne v vrsto SMS, ki so obtičali (prekinjen proces),
 * - doda opomnike za jutrišnje rezervacije (med 10:00 in 20:00),
 * - pošlje čakajoče SMS in ponovi neuspele (2, 4, 8 … min, največ 5 poskusov).
 *
 * Mapa lib/ je zaprta za splet (.htaccess), skripta deluje samo iz ukazne vrstice.
 */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/db.php';
require __DIR__ . '/booking.php';
require __DIR__ . '/orders.php';

sms_unstick();
$reminders = sms_queue_reminders();
$sent = sms_dispatch(50);
echo date('Y-m-d H:i:s') . " opomniki=$reminders obdelanih_sms=$sent\n";
