<?php
// Kopiraj v config.php in izpolni.
return [
    // 'mysql' na cPanelu, 'sqlite' za lokalni test
    'driver'   => 'mysql',
    'mysql'    => [
        'host'    => 'localhost',
        'dbname'  => 'uporabnik_tatjanamiza',
        'user'    => 'uporabnik_tm',
        'pass'    => 'GESLO',
        'charset' => 'utf8mb4',
    ],
    'sqlite_path' => __DIR__ . '/data/tatjana.sqlite',
    'timezone'    => 'Europe/Ljubljana',
    // Geslo za enkratno namestitev (install.php). Po namestitvi izbriši install.php.
    'install_key' => 'spremeni-me',
    // SMS gostom (lib/sms.php, navodila v docs/SMS.md). Brez tega bloka ali s 'log' se SMS samo zapišejo.
    'sms' => [
        'provider'       => 'log',          // 'didww' ko je trunk pripravljen
        'sender_default' => 'TatjanaMiza',  // če restavracija v Nastavitvah nima svojega imena pošiljatelja
        'callback_token' => 'DOLG-NAKLJUCEN-NIZ', // del naslova sms-callback.php?t=...
        'didww' => [
            'endpoint' => 'https://eu.sms-out.didww.com/outbound_messages',
            'user'     => '',               // uporabnik HTTP OUT trunka
            'pass'     => '',               // geslo HTTP OUT trunka
        ],
    ],
];
