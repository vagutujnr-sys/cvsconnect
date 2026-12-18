<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$emailerApiToken = getenv('EMAILER_API_TOKEN') ?: '748c4356ebb591b0bb4ff7534cf4e66832dffed9d21619939584d6d8e7916356';
$smsPopApiToken = getenv('SMSPOP_API_TOKEN') ?: '397|E7fDtLuHq0uEdQIUjG98b43BbbENc6RPsX1gPiWm336fe473';
$smsPopSenderId = getenv('SMSPOP_SENDER_ID') ?: 'SMSPoP';
$fromAddress = getenv('EMAILER_FROM_ADDRESS') ?: 'notify@cvsz.co.zw';
$fromName = getenv('EMAILER_FROM_NAME') ?: 'CVSZ';
$logoUrl = getenv('EMAILER_LOGO_URL') ?: 'https://emailer.cvsz.co.zw/logo.png';

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function clean_header(string $value): string
{
    return trim(str_replace(["\r", "\n"], '', $value));
}

$fromName = clean_header($fromName);

function limit_text(string $value, int $length): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, $length) : substr($value, 0, $length);
}

function send_sms_campaign(string $token, string $senderId, string $name, string $message, string $phone): array
{
    if (!function_exists('curl_init')) {
        return ['status' => 'failed', 'error' => 'The PHP cURL extension is unavailable.'];
    }

    $handle = curl_init('https://smspop.co.zw/api/campaigns');
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_TIMEOUT => 120,
        CURLOPT_POSTFIELDS => json_encode([
            'name' => limit_text($name, 255),
            'message' => limit_text($message, 2000),
            'sender_id' => $senderId,
            'contact_import_method' => 'manual',
            'manual_contacts' => $phone,
        ]),
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Accept: application/json',
            'Authorization: Bearer ' . $token,
        ],
    ]);

    $response = curl_exec($handle);
    $httpStatus = (int) curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if ($response === false) {
        return ['status' => 'failed', 'error' => $curlError ?: 'SMSPoP request failed.'];
    }

    $result = json_decode($response, true);
    if ($httpStatus !== 200 || !is_array($result) || ($result['success'] ?? false) !== true) {
        return [
            'status' => 'failed',
            'error' => is_array($result) ? (string) ($result['message'] ?? "SMSPoP HTTP {$httpStatus}.") : "SMSPoP HTTP {$httpStatus}.",
        ];
    }

    $contact = $result['data']['contacts'][0] ?? null;
    if (!is_array($contact) || ($contact['status'] ?? '') !== 'sent') {
        return [
            'status' => 'failed',
            'error' => is_array($contact) ? (string) ($contact['reason'] ?? 'SMSPoP did not accept the message.') : 'SMSPoP returned no contact result.',
        ];
    }

    return [
        'status' => 'sent',
        'message_id' => isset($contact['message_id']) ? (string) $contact['message_id'] : null,
    ];
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['success' => false, 'error' => 'Method not allowed.']);
}

$authorization = $_SERVER['HTTP_AUTHORIZATION']
    ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
    ?? '';
if ($authorization === '' && function_exists('getallheaders')) {
    $headers = getallheaders();
    foreach ($headers as $name => $value) {
        if (strcasecmp((string) $name, 'Authorization') === 0) {
            $authorization = (string) $value;
            break;
        }
    }
}
if ($emailerApiToken === '') {
    respond(503, [
        'success' => false,
        'error' => 'EMAILER_API_TOKEN is not configured on the emailer host.',
    ]);
}
$providedToken = '';
if (preg_match('/^Bearer\s+(.+)$/i', $authorization, $matches)) {
    $providedToken = trim($matches[1]);
}
if ($providedToken === '') {
    $providedToken = trim((string) ($_SERVER['HTTP_X_EMAILER_TOKEN'] ?? ''));
}
if ($providedToken === '' && function_exists('getallheaders')) {
    foreach (getallheaders() as $name => $value) {
        if (strcasecmp((string) $name, 'X-Emailer-Token') === 0) {
            $providedToken = trim((string) $value);
            break;
        }
    }
}
if ($providedToken === '') {
    respond(401, [
        'success' => false,
        'error' => 'The emailer credential header did not reach PHP. Check the hosting header-forwarding configuration.',
    ]);
}
if (!hash_equals($emailerApiToken, $providedToken)) {
    respond(401, [
        'success' => false,
        'error' => 'The emailer credential received by PHP does not match the host EMAILER_API_TOKEN.',
    ]);
}

$requestBody = (string) file_get_contents('php://input', false, null, 0, 32769);
if (strlen($requestBody) > 32768) {
    respond(413, ['success' => false, 'error' => 'The request body is too large.']);
}
$input = json_decode($requestBody, true);
if (!is_array($input)) {
    respond(400, ['success' => false, 'error' => 'A JSON request body is required.']);
}

$recipientInput = trim((string) ($input['to'] ?? ''));
$recipient = $recipientInput === '' ? null : filter_var($recipientInput, FILTER_VALIDATE_EMAIL);
$phone = trim((string) ($input['phone'] ?? ''));
$sendSms = ($input['send_sms'] ?? false) === true;
$template = (string) ($input['template'] ?? 'notification');
$verificationCode = trim((string) ($input['verification_code'] ?? ''));
$verificationTemplate = $template === 'verification';
if (!in_array($template, ['notification', 'verification'], true)) {
    respond(422, ['success' => false, 'error' => 'Unsupported email template.']);
}
if ($verificationTemplate) {
    if (!preg_match('/^\d{6}$/', $verificationCode)) {
        respond(422, ['success' => false, 'error' => 'A six-digit verification code is required.']);
    }
    $sendSms = false;
}
$name = trim((string) ($input['name'] ?? ''));
$subject = clean_header((string) ($input['subject'] ?? ''));
$body = trim((string) ($input['body'] ?? ''));
if (($recipientInput !== '' && !$recipient) || ($recipient === null && (!$sendSms || $phone === ''))
    || $subject === '' || $body === '' || strlen($subject) > 200 || strlen($body) > 20000) {
    respond(422, ['success' => false, 'error' => 'A valid email or phone recipient, subject and message are required.']);
}
if (strlen($name) > 200) {
    respond(422, ['success' => false, 'error' => 'The recipient name is too long.']);
}

$emailResult = ['status' => 'skipped'];
if ($recipient !== null) {
    if (!filter_var($fromAddress, FILTER_VALIDATE_EMAIL) || $fromName === '') {
        $emailResult = ['status' => 'failed', 'error' => 'Email sender configuration is incomplete.'];
    } else {
        $safeName = htmlspecialchars($name !== '' ? $name : 'Member', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeSubject = htmlspecialchars($subject, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeBody = nl2br(htmlspecialchars($body, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'));
        $safeLogoUrl = htmlspecialchars($logoUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        if ($verificationTemplate) {
            $safeCode = htmlspecialchars($verificationCode, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $safeBody = '<p>Use this one-time code to verify your CVSZ Connect account:</p>'
                . '<p style="margin:24px 0;padding:18px;text-align:center;background:#f4f6f4;border-radius:8px;'
                . 'font-size:30px;font-weight:bold;letter-spacing:8px;color:#21352b">' . $safeCode . '</p>'
                . '<p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>';
        }
        $html = '<!doctype html><html><body style="margin:0;background:#f4f6f4;font-family:Arial,sans-serif;color:#21352b">'
            . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px"><tr><td align="center">'
            . '<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #dfe5df;border-radius:8px">'
            . '<tr><td style="padding:24px;text-align:center;border-bottom:1px solid #e8ece8"><img src="' . $safeLogoUrl . '" alt="CVSZ" width="88" height="88" style="object-fit:contain">'
            . '<p style="margin:8px 0 0;font-weight:bold;font-size:18px">Council of Veterinary Surgeons of Zimbabwe</p></td></tr>'
            . '<tr><td style="padding:28px"><p style="margin:0 0 16px">Dear ' . $safeName . ',</p><h1 style="font-size:20px;margin:0 0 18px">' . $safeSubject . '</h1>'
            . '<div style="font-size:15px;line-height:1.6;white-space:normal">' . $safeBody . '</div>'
            . '<p style="font-size:12px;color:#66736a;margin:28px 0 0">This message was sent by CVSZ Connect. Please do not reply to this automated email.</p>'
            . '</td></tr></table></td></tr></table></body></html>';

        $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
        $encodedFromName = '=?UTF-8?B?' . base64_encode($fromName) . '?=';
        $headers = [
            'MIME-Version: 1.0',
            'Content-Type: text/html; charset=UTF-8',
            'Content-Transfer-Encoding: 8bit',
            'From: ' . $encodedFromName . ' <' . $fromAddress . '>',
            'X-Mailer: PHP/' . phpversion(),
        ];

        $emailResult = mail($recipient, $encodedSubject, $html, implode("\r\n", $headers))
            ? ['status' => 'sent']
            : ['status' => 'failed', 'error' => 'The server mail transport did not accept the message.'];
    }
}

$smsResult = ['status' => 'skipped'];
if ($sendSms && $phone !== '') {
    if ($smsPopApiToken === '' || $smsPopSenderId === '') {
        $smsResult = ['status' => 'failed', 'error' => 'SMSPoP sender configuration is incomplete.'];
    } else {
        $smsHeading = preg_replace('/^CVSZ(?:\s*[:|-]\s*|\s+)/i', '', $subject) ?? $subject;
        $smsMessage = "CVSZ: " . trim($smsHeading) . "\n" . trim(str_replace(["\r\n", "\r"], "\n", $body));
        $smsResult = send_sms_campaign($smsPopApiToken, $smsPopSenderId, $subject, $smsMessage, $phone);
    }
}

respond(200, [
    'success' => true,
    'email' => $emailResult,
    'sms' => $smsResult,
]);
