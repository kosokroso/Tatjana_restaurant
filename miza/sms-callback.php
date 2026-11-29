<?php
declare(strict_types=1);
/*
 * Povratni klic DIDWW o stanju SMS (HTTP OUT trunk -> Callback URL):
 *   https://kreativnisplet.si/miza/sms-callback.php?t=<callback_token iz config.php>
 *
 * DIDWW pošlje "outbound_message_callbacks" (Success / Routing error / Failed) in, če je pri
 * podpori vklopljeno, DLR s končnim stanjem operaterja (DELIVERED …). Brez pravilnega žetona 403.
 * Vedno odgovorimo 2xx, sicer DIDWW pošiljanje ponavlja do dva dni.
 */
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/booking.php';

header('Content-Type: application/json; charset=utf-8');
$token = (string)(config()['sms']['callback_token'] ?? '');
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || $token === '' || !hash_equals($token, (string)($_GET['t'] ?? ''))) {
    http_response_code(403);
    echo '{"ok":false}';
    exit;
}
$raw = file_get_contents('php://input', false, null, 0, 65536) ?: '';
$j = json_decode($raw, true);
$items = isset($j['data']['type']) ? [$j['data']] : (array)($j['data'] ?? []);
sms_schema();
foreach ($items as $d) {
    if (!is_array($d)) continue;
    $a = (array)($d['attributes'] ?? []);
    $pid = (string)($a['message_id'] ?? $a['id'] ?? $d['id'] ?? '');
    $st = strtoupper(trim((string)($a['status'] ?? '')));
    if ($pid === '' || $st === '') continue;
    $m = row('SELECT id, status FROM notifications WHERE provider_id = ?', [$pid]);
    if (!$m) continue;
    if (str_contains($st, 'DELIV') && !str_contains($st, 'UNDELIV')) $new = ['status' => 'delivered', 'error' => null];
    elseif ($st === 'SUCCESS') $new = $m['status'] === 'delivered' ? [] : ['status' => 'sent', 'error' => null];
    else $new = ['status' => 'failed', 'error' => mb_substr('Ponudnik: ' . ($a['status'] ?? '') . (isset($a['code_id']) ? ' (koda ' . $a['code_id'] . ')' : ''), 0, 250)];
    if ($new) update('notifications', $new + ['updated_at' => now_str()], 'id = ?', [(int)$m['id']]);
}
echo '{"ok":true}';
