<?php
declare(strict_types=1);
/*
 * SMS gostom: potrditev rezervacije, potrditev naročila, naročilo pripravljeno, opomnik dan prej.
 *
 * Potek: dogodek (rezervacija, naročilo …) zapiše sporočilo v tabelo notifications s stanjem
 * "queued". Pošlje se takoj po odgovoru strežnika (sms_kick) in, če to ne uspe, ob naslednjem
 * zagonu cron.php. Vsako sporočilo pošlje samo tisti, ki ga prvi prevzame (queued -> sending),
 * zato ga cron in zahteva ne pošljeta dvakrat.
 *
 * Zaščita (docs/VARNOST.md, "SMS zloraba"): en SMS istega tipa na rezervacijo/naročilo,
 * največ SMS_MAX_PER_RECIPIENT_DAY na številko na dan, SMS_MAX_PER_RESTAURANT_DAY na restavracijo,
 * samo mobilne številke (stacionarni telefoni SMS ne sprejmejo).
 *
 * Besedilo je brez šumnikov (č -> c): s šumniki ima en SMS 70 znakov namesto 160.
 * Ponudnik: config.php ['sms']['provider'] = 'didww' | 'log'. Brez nastavitve je "log":
 * sporočila se samo zapišejo (stanje "logged"), nič se ne pošlje.
 */

const SMS_MAX_PER_RECIPIENT_DAY = 6;
const SMS_MAX_PER_RESTAURANT_DAY = 300;
const SMS_MAX_ATTEMPTS = 5;
const SMS_KIND_LABEL = ['res_confirm' => 'Potrditev rezervacije', 'res_reminder' => 'Opomnik', 'order_confirm' => 'Potrditev naročila', 'order_ready' => 'Naročilo pripravljeno', 'test' => 'Testni SMS'];

/* Produkcijska tabela notifications je iz prvotne sheme (brez spodnjih stolpcev). Dodamo jih
   ob prvi uporabi, ker cPanel nima SSH za ročno migracijo. Deluje za MySQL in SQLite. */
function sms_schema(): void {
    static $done = false;
    if ($done) return;
    $cols = ['kind' => 'VARCHAR(30) NULL', 'ref_type' => 'VARCHAR(20) NULL', 'ref_id' => 'INT NULL', 'sender' => 'VARCHAR(20) NULL',
        'send_after' => 'DATETIME NULL', 'attempts' => 'INT NOT NULL DEFAULT 0', 'sent_at' => 'DATETIME NULL',
        'provider_id' => 'VARCHAR(64) NULL', 'error' => 'VARCHAR(255) NULL', 'updated_at' => 'DATETIME NULL'];
    try { q('SELECT ' . implode(', ', array_keys($cols)) . ' FROM notifications WHERE 1 = 0'); }
    catch (PDOException) {
        foreach ($cols as $c => $def) {
            try { db()->exec("ALTER TABLE notifications ADD COLUMN $c $def"); } catch (PDOException) { /* stolpec že obstaja */ }
        }
    }
    $done = true;
}

function sms_config(): array {
    $c = config()['sms'] ?? [];
    $c['provider'] = in_array($c['provider'] ?? 'log', ['didww', 'log'], true) ? ($c['provider'] ?? 'log') : 'log';
    return $c;
}
function sms_provider_label(): string {
    $c = sms_config();
    return $c['provider'] === 'didww' && !empty($c['didww']['user']) ? 'DIDWW' : 'ni nastavljen (sporočila se samo zapišejo)';
}

/* Ime pošiljatelja: alfanumerično, registrirano pri ponudniku (Sender ID Verification), ali številka. */
function sms_sender(array $settings): string {
    $s = trim((string)($settings['sms_sender'] ?? ''));
    // DIDWW: 2 do 11 znakov, samo a-z, A-Z, 0-9 (brez presledkov), vsaj ena črka.
    if (preg_match('/^[A-Za-z0-9]{2,11}$/', $s) && preg_match('/[A-Za-z]/', $s)) return $s;
    if (preg_match('/^\+?\d{8,15}$/', $s)) return ltrim($s, '+');
    return (string)(sms_config()['sender_default'] ?? 'TatjanaMiza');
}

/* Samo mobilne številke. Slovenske mobilne mreže: 030, 031, 040, 041, 049, 051, 064, 065, 068, 069, 070, 071. */
function sms_mobile(?string $phone): ?string {
    if (!$phone) return null;
    $p = normalize_phone($phone);
    if (str_starts_with($p, '+386')) return preg_match('/^\+386(30|31|40|41|49|51|64|65|68|69|70|71)\d{6}$/', $p) ? $p : null;
    return preg_match('/^\+[1-9]\d{7,14}$/', $p) ? $p : null;
}

/* Besedilo v GSM-7 (en SMS = 160 znakov): šumniki -> c, s, z, € -> EUR. Italijanski naglasi
   à è é ì ò ù so v naboru GSM-7, zato ostanejo. */
const SMS_GSM_EXTRA = 'àèéìòùÉÄÖÑÜäöñüß';
function sms_ascii(string $s): string {
    $s = strtr($s, ['č' => 'c', 'ć' => 'c', 'š' => 's', 'ž' => 'z', 'đ' => 'd', 'Č' => 'C', 'Ć' => 'C', 'Š' => 'S', 'Ž' => 'Z', 'Đ' => 'D',
        '€' => 'EUR', '„' => '"', '“' => '"', '”' => '"', '‘' => "'", '’' => "'", '–' => '-', '—' => '-', '…' => '...', "\u{00A0}" => ' ']);
    $out = '';
    foreach (mb_str_split($s) as $ch) {
        if (preg_match('/^[\x20-\x7E\n]$/', $ch) || mb_strpos(SMS_GSM_EXTRA, $ch) !== false) { $out .= $ch; continue; }
        $t = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $ch);
        $out .= $t !== false ? preg_replace('/[^\x20-\x7E]/', '', $t) : '';
    }
    return mb_substr(trim(preg_replace('/[ \t]+/', ' ', $out)), 0, 306);
}

/* ---------------- jezik sporočila ----------------
   Tatjana pošlje "lang" (jezik klica: sl, en, it). Brez njega se jezik določi po številki gosta:
   +386 slovenščina, +39 italijanščina, druge tuje angleščina. */
const SMS_LANGS = ['sl' => 'Slovenščina', 'en' => 'English', 'it' => 'Italiano'];
function clean_lang($v): ?string {
    $v = is_string($v) ? strtolower(trim($v)) : '';
    return isset(SMS_LANGS[$v]) ? $v : null;
}
function sms_lang(?string $lang, ?string $phone): string {
    if ($l = clean_lang($lang)) return $l;
    $p = $phone ? normalize_phone($phone) : '';
    if ($p === '' || str_starts_with($p, '+386')) return 'sl';
    return str_starts_with($p, '+39') ? 'it' : 'en';
}
/* Stolpec lang v reservations in orders: produkcijski bazi ga dodamo ob prvi uporabi (cPanel brez SSH). */
function lang_schema(): void {
    static $done = false;
    if ($done) return;
    foreach (['reservations', 'orders'] as $t) {
        try { q("SELECT lang FROM $t WHERE 1 = 0"); }
        catch (PDOException) { try { db()->exec("ALTER TABLE $t ADD COLUMN lang VARCHAR(5) NULL"); } catch (PDOException) { } }
    }
    $done = true;
}

const SMS_TPL = [
    'sl' => [
        'res_confirm' => '{r}: rezervacija potrjena za {when} ob {time}, {n}. Koda {code}.{tel}',
        'res_confirm_tel' => ' Sprememba ali odpoved: {phone}.',
        'res_reminder' => '{r}: opomnik na rezervacijo {when} ob {time}, {n}.{tel}',
        'res_reminder_tel' => ' Ce ne morete priti, nas prosim poklicite: {phone}.',
        'order_confirm' => '{r}: narocilo {code} prejeto. Prevzem {when} ob {time}, skupaj {total} EUR.',
        'order_ready' => '{r}: vase narocilo {code} je pripravljeno za prevzem.',
        'test' => '{r}: testni SMS iz aplikacije Tatjana Miza. Ce ste ga prejeli, posiljanje deluje.',
        'today' => 'danes', 'tomorrow' => 'jutri',
        'days' => ['', 'ponedeljek', 'torek', 'sreda', 'cetrtek', 'petek', 'sobota', 'nedelja'],
    ],
    'en' => [
        'res_confirm' => '{r}: reservation confirmed for {when} at {time}, {n}. Code {code}.{tel}',
        'res_confirm_tel' => ' To change or cancel, call {phone}.',
        'res_reminder' => '{r}: reminder of your reservation {when} at {time}, {n}.{tel}',
        'res_reminder_tel' => ' If you cannot come, please call us: {phone}.',
        'order_confirm' => '{r}: order {code} received. Pickup {when} at {time}, total {total} EUR.',
        'order_ready' => '{r}: your order {code} is ready for pickup.',
        'test' => '{r}: test SMS from Tatjana Miza. If you received it, sending works.',
        'today' => 'today', 'tomorrow' => 'tomorrow',
        'days' => ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        'months' => ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    ],
    'it' => [
        'res_confirm' => '{r}: prenotazione confermata per {when} alle {time}, {n}. Codice {code}.{tel}',
        'res_confirm_tel' => ' Per modifiche o disdette: {phone}.',
        'res_reminder' => '{r}: promemoria della prenotazione {when} alle {time}, {n}.{tel}',
        'res_reminder_tel' => ' Se non potete venire, chiamateci: {phone}.',
        'order_confirm' => '{r}: ordine {code} ricevuto. Ritiro {when} alle {time}, totale {total} EUR.',
        'order_ready' => '{r}: il vostro ordine {code} è pronto per il ritiro.',
        'test' => '{r}: SMS di prova da Tatjana Miza. Se lo avete ricevuto, l\'invio funziona.',
        'today' => 'oggi', 'tomorrow' => 'domani',
        'days' => ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'],
        'months' => ['', 'gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
    ],
];
function sms_persons(int $n, string $lang = 'sl'): string {
    if ($lang === 'en') return $n . ($n === 1 ? ' person' : ' people');
    if ($lang === 'it') return $n . ($n === 1 ? ' persona' : ' persone');
    $k = $n % 100;
    return $n . ' ' . ($k === 1 ? 'oseba' : ($k === 2 ? 'osebi' : ($k === 3 || $k === 4 ? 'osebe' : 'oseb')));
}
/* "danes, nedelja 29. 11." · "today, Sunday 29 Nov" · "oggi, domenica 29 nov" */
function sms_when(string $dt, string $lang = 'sl'): string {
    $T = SMS_TPL[$lang]; $d = dt($dt); $day = $d->format('Y-m-d');
    $word = $day === date('Y-m-d') ? $T['today'] : ($day === date('Y-m-d', strtotime('+1 day')) ? $T['tomorrow'] : '');
    $date = $lang === 'sl' ? $d->format('j. n.') : $d->format('j') . ' ' . $T['months'][(int)$d->format('n')];
    return ($word ? "$word, " : '') . $T['days'][(int)$d->format('N')] . ' ' . $date;
}
/* Telefon restavracije: domačim gostom 05 777 4121, tujim +386 5 777 4121. */
function sms_restaurant(int $rid): array {
    $r = get_restaurant($rid);
    $p = $r['phone'] ? normalize_phone($r['phone']) : '';
    $local = $p ? preg_replace('/^\+386(\d)(\d{3})(\d{3,4})$/', '0$1 $2 $3', $p) : '';
    $intl = $p ? preg_replace('/^\+386(\d)(\d{3})(\d{3,4})$/', '+386 $1 $2 $3', $p) : '';
    return [$r, restaurant_settings($r), trim((string)$r['name']), $local, $intl];
}
function sms_text(int $rid, string $kind, string $lang, array $v = []): string {
    [, , $name, $local, $intl] = sms_restaurant($rid);
    $T = SMS_TPL[$lang] ?? SMS_TPL['sl'];
    $phone = $lang === 'sl' ? $local : $intl;
    $v += ['r' => $name, 'tel' => isset($T[$kind . '_tel']) && $phone ? strtr($T[$kind . '_tel'], ['{phone}' => $phone]) : ''];
    $repl = [];
    foreach ($v as $k => $x) $repl['{' . $k . '}'] = (string)$x;
    return strtr($T[$kind], $repl);
}

/* ---------------- dogodki ---------------- */
function sms_res_vars(array $res, string $lang): array {
    return ['when' => sms_when($res['start_at'], $lang), 'time' => hm(dt($res['start_at'])), 'n' => sms_persons((int)$res['party_size'], $lang), 'code' => $res['code']];
}
function sms_reservation_confirmed(int $rid, array $res): void {
    $lang = sms_lang($res['lang'] ?? null, $res['phone'] ?? null);
    sms_queue($rid, 'res_confirm', 'reservation', (int)$res['id'], $res['phone'] ?? null, sms_text($rid, 'res_confirm', $lang, sms_res_vars($res, $lang)));
}
function sms_reservation_reminder(int $rid, array $res): void {
    $lang = sms_lang($res['lang'] ?? null, $res['phone'] ?? null);
    sms_queue($rid, 'res_reminder', 'reservation', (int)$res['id'], $res['phone'] ?? null, sms_text($rid, 'res_reminder', $lang, sms_res_vars($res, $lang)));
}
function sms_order_confirmed(int $rid, array $o): void {
    $lang = sms_lang($o['lang'] ?? null, $o['phone'] ?? null);
    $total = number_format(((int)$o['total_cents']) / 100, 2, $lang === 'en' ? '.' : ',', '');
    sms_queue($rid, 'order_confirm', 'order', (int)$o['id'], $o['phone'] ?? null,
        sms_text($rid, 'order_confirm', $lang, ['code' => $o['code'], 'when' => sms_when($o['pickup_at'], $lang), 'time' => hm(dt($o['pickup_at'])), 'total' => $total]));
}
function sms_order_ready(int $rid, array $o): void {
    $lang = sms_lang($o['lang'] ?? null, $o['phone'] ?? null);
    sms_queue($rid, 'order_ready', 'order', (int)$o['id'], $o['phone'] ?? null, sms_text($rid, 'order_ready', $lang, ['code' => $o['code']]));
}

/* ---------------- vrsta ---------------- */
/** Zapiše sporočilo. Vrne id vrstice ali null, če je isto sporočilo že bilo poslano. */
function sms_queue(int $rid, string $kind, ?string $refType, ?int $refId, ?string $phone, string $body, ?string $sendAfter = null): ?int {
    sms_schema();
    [, $s] = sms_restaurant($rid);
    if ($refType && $kind !== 'test') {
        $dup = val("SELECT id FROM notifications WHERE restaurant_id = ? AND kind = ? AND ref_type = ? AND ref_id = ? AND status IN ('queued','sending','sent','delivered','logged')",
            [$rid, $kind, $refType, $refId]);
        if ($dup) return null;
    }
    $to = sms_mobile($phone);
    $status = !$s['sms_enabled'] && $kind !== 'test' ? 'disabled' : ($to ? 'queued' : 'skipped');
    $id = insert('notifications', [
        'restaurant_id' => $rid, 'channel' => 'sms', 'recipient' => $to ?? (string)($phone ?? ''), 'body' => sms_ascii($body),
        'status' => $status, 'created_at' => now_str(), 'updated_at' => now_str(), 'kind' => $kind, 'ref_type' => $refType, 'ref_id' => $refId,
        'sender' => sms_sender($s), 'send_after' => $sendAfter, 'attempts' => 0,
        'error' => $status === 'skipped' ? 'Številka ni mobilna ali manjka.' : null,
    ]);
    if ($status === 'queued') sms_kick();
    return $id;
}

/* Pošlji takoj po odgovoru (gost in osebje ne čakata na ponudnika SMS). Če spletni strežnik
   ne zna zaključiti odgovora vnaprej, se pošlje pred koncem zahteve; cron je rezerva. */
function sms_kick(): void {
    static $on = false;
    if ($on || PHP_SAPI === 'cli') return;
    $on = true;
    register_shutdown_function(function () {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        try { sms_dispatch(5); } catch (Throwable $e) { error_log('sms_dispatch: ' . $e->getMessage()); }
    });
}

/** Pošlje čakajoča sporočila. Vrne število obdelanih. */
function sms_dispatch(int $limit = 20, ?int $onlyId = null): int {
    sms_schema();
    $now = now_str();
    $sql = "SELECT * FROM notifications WHERE channel = 'sms' AND status = 'queued' AND attempts < ? AND (send_after IS NULL OR send_after <= ?)";
    $p = [SMS_MAX_ATTEMPTS, $now];
    if ($onlyId) { $sql .= ' AND id = ?'; $p[] = $onlyId; }
    $n = 0;
    foreach (rows($sql . ' ORDER BY id LIMIT ' . max(1, $limit), $p) as $m) {
        // prevzem: samo en proces dobi to vrstico
        $st = q("UPDATE notifications SET status = 'sending', attempts = attempts + 1, updated_at = ? WHERE id = ? AND status = 'queued'", [now_str(), $m['id']]);
        if ($st->rowCount() !== 1) continue;
        $n++;
        $day = date('Y-m-d 00:00:00');
        $sentStates = "('sending','sent','delivered','logged')";
        if ((int)val("SELECT COUNT(*) FROM notifications WHERE recipient = ? AND status IN $sentStates AND created_at >= ? AND id <> ?", [$m['recipient'], $day, $m['id']]) >= SMS_MAX_PER_RECIPIENT_DAY
            || (int)val("SELECT COUNT(*) FROM notifications WHERE restaurant_id = ? AND status IN $sentStates AND created_at >= ? AND id <> ?", [$m['restaurant_id'], $day, $m['id']]) >= SMS_MAX_PER_RESTAURANT_DAY) {
            update('notifications', ['status' => 'blocked', 'error' => 'Dnevna meja SMS dosežena.', 'updated_at' => now_str()], 'id = ?', [$m['id']]);
            continue;
        }
        [$ok, $pid, $err, $permanent] = sms_send((string)$m['sender'], (string)$m['recipient'], (string)$m['body']);
        if ($ok) {
            update('notifications', ['status' => sms_config()['provider'] === 'log' ? 'logged' : 'sent', 'provider_id' => $pid, 'sent_at' => now_str(), 'error' => null, 'updated_at' => now_str()], 'id = ?', [$m['id']]);
        } elseif ($permanent || (int)$m['attempts'] + 1 >= SMS_MAX_ATTEMPTS) {
            update('notifications', ['status' => 'failed', 'error' => mb_substr((string)$err, 0, 250), 'updated_at' => now_str()], 'id = ?', [$m['id']]);
        } else {
            // naslednji poskus čez 2, 4, 8 … minut
            $wait = 2 ** ((int)$m['attempts'] + 1);
            update('notifications', ['status' => 'queued', 'error' => mb_substr((string)$err, 0, 250), 'send_after' => date('Y-m-d H:i:s', time() + $wait * 60), 'updated_at' => now_str()], 'id = ?', [$m['id']]);
        }
    }
    return $n;
}

/** @return array{0:bool,1:?string,2:?string,3:bool} [uspeh, id pri ponudniku, napaka, trajna napaka] */
function sms_send(string $from, string $to, string $text): array {
    $c = sms_config();
    if ($c['provider'] === 'log') return [true, 'log-' . bin2hex(random_bytes(6)), null, false];
    $d = $c['didww'] ?? [];
    if (empty($d['user']) || empty($d['pass'])) return [false, null, 'DIDWW ni nastavljen v config.php.', true];
    // DIDWW Outbound SMS API (JSON:API): destination in source sta številki brez "+", ali alfanumerično ime pošiljatelja.
    $payload = json_encode(['data' => ['type' => 'outbound_messages', 'attributes' => [
        'destination' => ltrim($to, '+'), 'source' => ltrim($from, '+'), 'content' => $text]]], JSON_UNESCAPED_UNICODE);
    $url = $d['endpoint'] ?? 'https://eu.sms-out.didww.com/outbound_messages';
    [$code, $resp, $err] = sms_http_post($url, $payload, ['Content-Type: application/vnd.api+json', 'Accept: application/vnd.api+json',
        'Authorization: Basic ' . base64_encode($d['user'] . ':' . $d['pass'])]);
    if ($code === 201 || $code === 200) {
        $j = json_decode((string)$resp, true);
        return [true, (string)($j['data']['id'] ?? ''), null, false];
    }
    $msg = $err ?: "HTTP $code: " . mb_substr(trim(strip_tags((string)$resp)), 0, 200);
    // 400 (napačna zahteva), 401 (geslo ali IP), 415: ponovitev ne pomaga. 429 in 5xx ter omrežne napake: poskusi znova.
    return [false, null, $msg, in_array($code, [400, 401, 403, 404, 415, 422], true)];
}

/** @return array{0:int,1:?string,2:?string} [HTTP koda, telo, napaka povezave] */
function sms_http_post(string $url, string $body, array $headers): array {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 5]);
        $resp = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = $resp === false ? curl_error($ch) : null;
        curl_close($ch);
        return [$code, $resp === false ? null : $resp, $err];
    }
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'timeout' => 10, 'ignore_errors' => true]]);
    $resp = @file_get_contents($url, false, $ctx);
    $code = 0;
    foreach ($http_response_header ?? [] as $h) if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) $code = (int)$m[1];
    return [$code, $resp === false ? null : $resp, $resp === false ? 'Povezava s ponudnikom SMS ni uspela.' : null];
}

/* ---------------- cron ---------------- */
/** Opomniki za jutrišnje rezervacije (med 10:00 in 20:00, samo za rezervacije, starejše od 12 ur). */
function sms_queue_reminders(): int {
    $h = (int)date('G');
    if ($h < 10 || $h >= 20) return 0;
    $n = 0;
    $from = date('Y-m-d 00:00:00', strtotime('+1 day'));
    $to = date('Y-m-d 00:00:00', strtotime('+2 days'));
    foreach (rows('SELECT id, settings FROM restaurants') as $r) {
        $s = restaurant_settings($r);
        if (!$s['sms_enabled'] || empty($s['sms_reminders'])) continue;
        $list = rows("SELECT * FROM reservations WHERE restaurant_id = ? AND status = 'confirmed' AND phone IS NOT NULL AND start_at >= ? AND start_at < ? AND created_at <= ?",
            [(int)$r['id'], $from, $to, date('Y-m-d H:i:s', time() - 12 * 3600)]);
        foreach ($list as $res) { sms_reservation_reminder((int)$r['id'], $res); $n++; }
    }
    return $n;
}
/** Sporočila, obtičala v "sending" (prekinjen proces), vrne v vrsto. */
function sms_unstick(): void {
    sms_schema();
    q("UPDATE notifications SET status = 'queued', updated_at = ? WHERE status = 'sending' AND updated_at < ?", [now_str(), date('Y-m-d H:i:s', time() - 600)]);
}

/** Za vmesnik osebja. */
function sms_out(array $m): array {
    return ['id' => (int)$m['id'], 'kind' => $m['kind'], 'label' => SMS_KIND_LABEL[$m['kind'] ?? ''] ?? 'SMS', 'status' => $m['status'],
        'recipient' => $m['recipient'], 'body' => $m['body'], 'error' => $m['error'] ?? null, 'created_at' => $m['created_at'], 'sent_at' => $m['sent_at'] ?? null];
}
